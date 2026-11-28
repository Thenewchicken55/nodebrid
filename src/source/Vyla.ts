import { ContentType, Subtitle } from 'stremio-addon-sdk';
import { NotFoundError } from '../error';
import { Context, CountryCode, Format } from '../types';
import { envGet, Fetcher, getTmdbId, Id } from '../utils';
import { ResolvedStream, Source, SourceResult } from './Source';
import { checkVylaPlayback } from './VylaPlayback';
import { getVylaStreamSubtitles, getVylaTitleSubtitles, VylaSubtitleClient, VylaSubtitleTrack } from './VylaSubtitles';

export const DEFAULT_VYLA_PROVIDERS = ['vidlink', 'vidzee', 'netmirror', 'showbox', 'vidapi'];

export interface VylaProvider {
  key: string;
  label: string;
  disabled?: boolean;
}

export interface VylaStream {
  url: string;
  server?: string;
  quality?: string;
  type?: string;
  headers?: Record<string, string>;
  subtitles?: VylaSubtitleTrack[];
}

export interface VylaClient extends VylaSubtitleClient {
  getSources(excludeDisabled?: boolean): VylaProvider[];
  getStream(key: string, id: string, season?: number | null, episode?: number | null, clientIP?: string): Promise<VylaStream | { allUrls: VylaStream[] } | null>;
}

type VylaSdkConstructor = new (options: { tmdbApiKey: string }) => VylaClient;

export type VylaSdkLoader = () => Promise<{ default: VylaSdkConstructor }>;

export interface VylaStatus {
  available: boolean;
  // why the pack is not available, shown on the configure page
  reason?: string;
  // provider labels when enabled, provider keys when disabled
  providers: string[];
}

export interface VylaPack {
  sources: Source[];
  status: VylaStatus;
}

let vylaStatus: VylaStatus = {
  available: false,
  reason: 'the Vyla provider pack has not been loaded yet',
  providers: [],
};

export const getVylaStatus = (): VylaStatus => vylaStatus;

export const setVylaStatus = (status: VylaStatus): void => {
  vylaStatus = status;
};

// @vyla-entertainment/sdk is ESM-only and uses top-level await, so it can not be required.
/* istanbul ignore next */
const loadVylaSdk: VylaSdkLoader = async () => await import('@vyla-entertainment/sdk');

const heightFromQuality = (quality: string | undefined): number | undefined => {
  const match = quality ? /\d{3,4}/.exec(quality) : null;

  return match ? parseInt(match[0]) : undefined;
};

export class Vyla extends Source {
  public readonly id: string;

  public readonly label: string;

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://vyla.cc';

  // provider URLs contain short-lived CDN tokens, so they are cached far shorter than other sources
  public override readonly ttl = 3600000; // 1h

  private readonly fetcher: Fetcher;

  private readonly client: VylaClient;

  private readonly provider: VylaProvider;

  private readonly checkPlayback = envGet('VYLA_PLAYBACK_CHECK') !== 'off';

  protected override get cacheNamespace(): string {
    return `${this.id}_playback-v2-${this.checkPlayback}`;
  }

  public constructor(fetcher: Fetcher, client: VylaClient, provider: VylaProvider) {
    super();

    this.fetcher = fetcher;
    this.client = client;
    this.provider = provider;
    this.id = `vyla-${provider.key}`;
    this.label = `Vyla ${provider.label}`;
  }

  protected async handleInternal(ctx: Context, _type: ContentType, id: Id): Promise<SourceResult[]> {
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);
    const result = await this.client.getStream(this.provider.key, `${tmdbId.id}`, tmdbId.season ?? null, tmdbId.episode ?? null, ctx.ip);

    if (!result) {
      throw new NotFoundError(`No stream found by Vyla provider "${this.provider.key}"`);
    }

    const candidates = 'allUrls' in result ? result.allUrls : [result];

    if (!candidates.length) {
      return [];
    }

    const [checked, titleSubtitles] = await Promise.all([
      Promise.all(candidates.map(candidate => this.resolveCandidate(candidate))),
      getVylaTitleSubtitles(this.client, tmdbId),
    ]);
    const results = checked.filter(candidate => candidate !== undefined);

    if (!results.length) {
      throw new Error('No Vyla stream passed playback validation');
    }

    return results.map(({ result, subtitles }) => {
      const combined = [...new Map([...titleSubtitles, ...subtitles].map(subtitle => [subtitle.url, subtitle])).values()];
      return {
        ...result,
        ...(combined.length && { resolved: { ...result.resolved, subtitles: combined } }),
      };
    });
  };

  private async resolveCandidate(stream: VylaStream): Promise<{ result: SourceResult & { resolved: ResolvedStream }; subtitles: Subtitle[] } | undefined> {
    try {
      const url = new URL(stream.url);
      const format = stream.type === 'hls' || /\.m3u8?$/i.test(url.pathname) ? Format.hls : Format.mp4;
      const [checkedFormat, subtitles] = await Promise.all([
        this.checkPlayback ? checkVylaPlayback(url, format, stream.headers) : format,
        stream.subtitles ? getVylaStreamSubtitles(stream.subtitles) : [],
      ]);
      return checkedFormat && { result: this.toSourceResult(stream, url, checkedFormat), subtitles };
    } catch {
      return undefined;
    }
  }

  private toSourceResult(stream: VylaStream, url: URL, format: Format): SourceResult & { resolved: ResolvedStream } {
    const height = heightFromQuality(stream.quality);

    return {
      url,
      meta: { countryCodes: [CountryCode.multi] },
      resolved: {
        format,
        label: stream.server?.trim() || this.provider.label,
        ...(height !== undefined && { height }),
        ...(stream.headers !== undefined && { requestHeaders: stream.headers }),
      },
    };
  };
}

const requestedProviderKeys = (): string[] => {
  const configured = (envGet('VYLA_PROVIDERS') ?? '').split(',').map(provider => provider.trim()).filter(Boolean);

  return configured.length ? configured : DEFAULT_VYLA_PROVIDERS;
};

const disabledPack = (reason: string): VylaPack => ({
  sources: [],
  status: {
    available: false,
    reason,
    providers: requestedProviderKeys(),
  },
});

export const createVylaPack = async (fetcher: Fetcher, loadSdk: VylaSdkLoader = loadVylaSdk): Promise<VylaPack> => {
  if (envGet('VYLA_ENABLED') === 'off') {
    return disabledPack('VYLA_ENABLED=off');
  }

  const tmdbApiKey = envGet('VYLA_TMDB_API_KEY');
  if (!tmdbApiKey) {
    return disabledPack('VYLA_TMDB_API_KEY is not set');
  }

  let client: VylaClient;
  try {
    const { default: VylaSDK } = await loadSdk();
    client = new VylaSDK({ tmdbApiKey });
  } catch (error) {
    return disabledPack(`@vyla-entertainment/sdk could not be loaded (${error instanceof Error ? error.message : String(error)})`);
  }

  const available = client.getSources(false);
  if (!available.length) {
    return disabledPack('the SDK reports no enabled providers');
  }

  const requested = requestedProviderKeys();

  const sources = requested
    .map(key => available.find(provider => provider.key === key))
    .filter((provider): provider is VylaProvider => provider !== undefined && !provider.disabled)
    .map(provider => new Vyla(fetcher, client, provider));

  if (!sources.length) {
    return disabledPack(`none of the configured providers (${requested.join(', ')}) is available`);
  }

  return {
    sources,
    status: {
      available: true,
      providers: sources.map(source => source.label),
    },
  };
};

export const createVylaSources = async (fetcher: Fetcher, loadSdk?: VylaSdkLoader): Promise<Source[]> => {
  const { sources, status } = await createVylaPack(fetcher, loadSdk);

  setVylaStatus(status);

  return sources;
};
