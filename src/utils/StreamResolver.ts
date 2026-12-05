import { Mutex } from 'async-mutex';
import bytes from 'bytes';
import { ContentType, Stream, Subtitle } from 'stremio-addon-sdk';
import winston from 'winston';
import { logErrorAndReturnNiceString } from '../error';
import { ExtractorRegistry } from '../extractor';
import { ResolvedStream, Source } from '../source';
import { Context, CountryCode, Format, Meta, UrlResult } from '../types';
import { isResolutionExcluded, showErrors, showExternalUrls } from './config';
import { envGetAppName } from './env';
import { Id } from './id';
import { flagFromCountryCode } from './language';
import { getClosestResolution } from './resolution';
import { getStreamSubtitles, getTitleSubtitles, SubtitleClient } from './Subtitles';

interface ResolveResponse {
  streams: Stream[];
  ttl?: number;
}

export class StreamResolver {
  private readonly logger: winston.Logger;
  private readonly extractorRegistry: ExtractorRegistry;
  private readonly subtitleClient: SubtitleClient | undefined;

  public constructor(logger: winston.Logger, extractorRegistry: ExtractorRegistry, subtitleClient?: SubtitleClient) {
    this.logger = logger;
    this.extractorRegistry = extractorRegistry;
    this.subtitleClient = subtitleClient;
  }

  public async resolve(ctx: Context, sources: Source[], type: ContentType, id: Id): Promise<ResolveResponse> {
    if (sources.length === 0) {
      return {
        streams: [
          {
            name: envGetAppName(),
            title: '⚠️ No sources found. Please re-configure the plugin.',
            externalUrl: ctx.hostUrl.href,
          },
        ],
      };
    }

    // awaited on purpose: a fire-and-forget lookup loses its race against the stream
    // resolution and then the streams are returned without any subtitles at all
    let titleSubtitles: Subtitle[] = [];
    if (this.subtitleClient) {
      titleSubtitles = await getTitleSubtitles(this.subtitleClient, ctx, id);
    }

    const streams: Stream[] = [];

    let sourceErrorCount = 0;
    const sourceErrorCountMutex = new Mutex();

    const urlResults: UrlResult[] = [];

    const urlResultsCountByCountryCode = new Map<CountryCode, number>();
    const urlResultsCountByCountryCodeMutex = new Mutex();

    const skippedFallbackSources: Source[] = [];

    const handleSource = async (source: Source, countUrlResultsByCountryCode: boolean) => {
      try {
        const sourceResults = await source.handle(ctx, type, id);
        const sourceUrlResults = await Promise.all(
          sourceResults.map(({ url, meta, resolved }) => {
            if (resolved) {
              return this.buildResolvedUrlResult(source, url, resolved, meta);
            }

            return this.extractorRegistry.handle(ctx, url, { sourceLabel: source.label, sourceId: source.id, priority: source.priority, ...meta }, true);
          }),
        );

        for (const urlResult of sourceUrlResults.flat()) {
          urlResults.push(urlResult);

          if (urlResult.error || !countUrlResultsByCountryCode) {
            continue;
          }

          await urlResultsCountByCountryCodeMutex.runExclusive(() => {
            urlResult.meta?.countryCodes?.forEach((countryCode) => {
              urlResultsCountByCountryCode.set(countryCode, (urlResultsCountByCountryCode.get(countryCode) ?? 0) + 1);
            });
          });
        }
      } catch (error) {
        await sourceErrorCountMutex.runExclusive(() => {
          sourceErrorCount++;
        });

        if (showErrors(ctx.config)) {
          streams.push({
            name: envGetAppName(),
            title: [`🔗 ${source.label}`, logErrorAndReturnNiceString(ctx, this.logger, source.id, error)].join('\n'),
            externalUrl: source.baseUrl,
          });
        }
      }
    };

    // Resolve non-fallback sources in parallel extracting all their results
    const sourcePromises = sources.map(async (source) => {
      if (!source.contentTypes.includes(type)) {
        return;
      }

      if (source.useOnlyWithMaxUrlsFound !== undefined) {
        skippedFallbackSources.push(source);
        return;
      }

      await handleSource(source, true);
    });
    await Promise.all(sourcePromises);

    // Resolve fallback sources if we didn't get enough results already
    const skippedFallbackSourcePromises = skippedFallbackSources.map(async (skippedFallbackSource) => {
      const resultCount = urlResults.reduce((accumulator, urlResult) => accumulator + Number(this.arraysIntersect(skippedFallbackSource.countryCodes, /* istanbul ignore next */ urlResult.meta?.countryCodes ?? [])), 0);
      if (resultCount > (skippedFallbackSource.useOnlyWithMaxUrlsFound as number)) {
        return;
      }

      await handleSource(skippedFallbackSource, false);
    });
    await Promise.all(skippedFallbackSourcePromises);

    urlResults.sort((a, b) => {
      if (a.error || b.error) {
        return a.error ? -1 : 1;
      }

      if (a.isExternal || b.isExternal) {
        return a.isExternal ? 1 : -1;
      }

      const heightComparison = (b.meta?.height ?? 0) - (a.meta?.height ?? 0);
      if (heightComparison !== 0) {
        return heightComparison;
      }

      const bytesComparison = (b.meta?.bytes ?? 0) - (a.meta?.bytes ?? 0);
      if (bytesComparison !== 0) {
        return bytesComparison;
      }

      const priorityComparison = (b.meta?.priority ?? 0) - (a.meta?.priority ?? 0);
      if (priorityComparison !== 0) {
        return priorityComparison;
      }

      return a.label.localeCompare(b.label);
    });

    const errorCount = urlResults.reduce((count, urlResult) => urlResult.error ? count + 1 : count, sourceErrorCount);
    this.logger.info(`Got ${urlResults.length} url results, including ${errorCount} errors`, ctx);

    const selected = urlResults
      .filter(urlResult => (!urlResult.error || showErrors(ctx.config)) && !isResolutionExcluded(ctx.config, getClosestResolution(urlResult.meta?.height)))
      .filter((urlResult, index, self) =>
        // Remove duplicate URLs
        index === self.findIndex(t => t.url.href === urlResult.url.href),
      );
    const candidates = await Promise.all(selected.map(async urlResult => ({
      urlResult,
      nativeSubtitles: urlResult.subtitles ? await getStreamSubtitles(urlResult.subtitles) : [],
    })));
    streams.push(
      ...candidates.map(({ urlResult, nativeSubtitles }) => {
        const browserAudioUnsafe = this.hasBrowserUnsafeAudio(urlResult);
        const subtitles = urlResult.isExternal || urlResult.error
          ? []
          : [...new Map([...titleSubtitles, ...nativeSubtitles].map(track => [track.url, track])).values()];

        return {
          ...this.buildUrl(urlResult),
          name: this.buildName(ctx, urlResult),
          ...(subtitles.length > 0 && { subtitles }),
          title: [
            this.buildTitle(ctx, urlResult),
            ...(browserAudioUnsafe ? ['🎧 Lossy surround audio (DD/DTS) may not play in web browsers — use the desktop app for sound.'] : []),
          ].join('\n'),
          behaviorHints: {
            bingeGroup: `nodebrid-${urlResult.meta?.sourceId}-${urlResult.meta?.extractorId}-${urlResult.meta?.countryCodes?.join('_')}`,
            ...(urlResult.format !== Format.mp4 && { notWebReady: true }),
            ...(urlResult.requestHeaders !== undefined && {
              notWebReady: true,
              proxyHeaders: { request: urlResult.requestHeaders },
            }),
            // browsers cannot decode AC3/E-AC3/DTS/TrueHD, so these play silently in the web client
            ...(browserAudioUnsafe && { notWebReady: true }),
            ...(urlResult.meta?.bytes && { videoSize: urlResult.meta.bytes }),
          },
        };
      }),
    );

    const ttl = sourceErrorCount === 0 ? this.determineTtl(urlResults) : undefined;

    return {
      streams,
      ...(ttl && { ttl }),
    };
  };

  // sources like Vyla resolve to a playable URL themselves, so no extractor is involved
  private buildResolvedUrlResult(source: Source, url: URL, resolved: ResolvedStream, meta: Meta): UrlResult {
    return {
      url,
      format: resolved.format,
      label: resolved.label,
      ttl: source.ttl,
      meta: {
        sourceLabel: source.label,
        sourceId: source.id,
        priority: source.priority,
        ...meta,
        ...(resolved.height !== undefined && { height: resolved.height }),
      },
      ...(resolved.requestHeaders !== undefined && { requestHeaders: resolved.requestHeaders }),
      ...(resolved.subtitles !== undefined && { subtitles: resolved.subtitles }),
    };
  };

  private arraysIntersect<T>(arr1: T[], arr2: T[]): boolean {
    return arr1.filter(item => arr2.includes(item)).length > 0;
  }

  private determineTtl(urlResults: UrlResult[]): number | undefined {
    if (!urlResults.length) {
      return 900000; // 15m
    }

    return Math.min(...urlResults.map(urlResult => urlResult.ttl as number));
  };

  private buildUrl(urlResult: UrlResult): { externalUrl: string } | { url: string } | { ytId: string } {
    /* istanbul ignore if */
    if (urlResult.ytId) {
      return { ytId: urlResult.ytId };
    }

    if (!urlResult.isExternal) {
      return { url: urlResult.url.href };
    }

    return { externalUrl: urlResult.url.href };
  };

  private buildName(ctx: Context, urlResult: UrlResult): string {
    let name = envGetAppName();

    urlResult.meta?.countryCodes?.forEach((countryCode) => {
      name += ` ${flagFromCountryCode(countryCode)}`;
    });

    if (urlResult.meta?.height) {
      name += ` ${getClosestResolution(urlResult.meta.height)}`;
    }

    if (urlResult.isExternal && showExternalUrls(ctx.config)) {
      name += ` ⚠️ external`;
    }

    return name;
  };

  // release filenames advertise the audio codec; DD/DTS-family codecs decode in mpv but not in browsers
  private hasBrowserUnsafeAudio(urlResult: UrlResult): boolean {
    const text = `${urlResult.meta?.title ?? ''} ${urlResult.label}`;

    return /\b(DD[25]\.\d|DDP|DD\+|EAC3|AC3|Atmos|DTS(?:-?HD)?|TrueHD)\b/i.test(text);
  }

  private buildTitle(ctx: Context, urlResult: UrlResult): string {
    const titleLines = [];

    if (urlResult.meta?.title) {
      titleLines.push(urlResult.meta.title);
    }

    const titleDetailsLine = [];
    if (urlResult.meta?.bytes) {
      titleDetailsLine.push(`💾 ${bytes.format(urlResult.meta.bytes, { unitSeparator: ' ' })}`);
    }
    const sourceLabel = urlResult.meta?.sourceLabel;
    if (sourceLabel && sourceLabel !== urlResult.label) {
      titleDetailsLine.push(`🔗 ${urlResult.label} from ${urlResult.meta?.sourceLabel}`);
    } else {
      titleDetailsLine.push(`🔗 ${urlResult.label}`);
    }
    titleLines.push(titleDetailsLine.join(' '));

    if (urlResult.error) {
      titleLines.push(logErrorAndReturnNiceString(ctx, this.logger, urlResult.meta?.sourceId ?? '', urlResult.error));
    }

    return titleLines.join('\n');
  };
}
