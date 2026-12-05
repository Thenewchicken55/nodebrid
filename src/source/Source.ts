import { Cacheable, CacheableMemory, Keyv } from 'cacheable';
import { ContentType } from 'stremio-addon-sdk';
import { NotFoundError } from '../error';
import { Context, CountryCode, Format, Meta, SubtitleTrack } from '../types';
import { createKeyvSqlite, Id } from '../utils';

export interface ResolvedStream {
  format: Format;
  label: string;
  height?: number;
  requestHeaders?: Record<string, string>;
  subtitles?: SubtitleTrack[];
}

export interface SourceResult {
  url: URL;
  meta: Meta;
  // url is already playable, no extractor is needed for this result
  resolved?: ResolvedStream;
}

const sourceResultCache = new Cacheable({
  nonBlocking: true,
  primary: new Keyv({ store: new CacheableMemory({ lruSize: 1024 }) }),
  secondary: createKeyvSqlite('source-cache-v3'),
  stats: true,
});

export const sourceResultCacheTtl = (sourceResults: SourceResult[], ttl: number): number => {
  // an empty result can also mean that a single per-request fetch failed and was silently
  // swallowed, so keep it only briefly instead of hiding a title's links for the full ttl
  return sourceResults.length > 0 ? ttl : 15 * 60 * 1000;
};

export abstract class Source {
  public abstract readonly id: string;

  public abstract readonly label: string;

  public readonly ttl: number = 43200000; // 12h

  public readonly useOnlyWithMaxUrlsFound: number | undefined = undefined; // fallback sources are only considered if we don't have enough URLs from others already

  public abstract readonly contentTypes: ContentType[];

  public abstract readonly countryCodes: CountryCode[];

  public abstract readonly baseUrl: string;

  public readonly priority: number = 0;

  protected abstract handleInternal(ctx: Context, type: ContentType, id: Id): Promise<(SourceResult[])>;

  public static stats() {
    return {
      sourceResultCache: sourceResultCache.stats,
    };
  };

  protected get cacheNamespace(): string {
    return this.id;
  }

  public async handle(ctx: Context, type: ContentType, id: Id): Promise<(SourceResult[])> {
    const cacheKey = `${this.cacheNamespace}_${id.toString()}`;

    let sourceResults = (await sourceResultCache.get<SourceResult[]>(cacheKey))
      ?.map(sourceResult => ({ ...sourceResult, url: new URL(sourceResult.url) }));

    if (!sourceResults) {
      try {
        sourceResults = await this.handleInternal(ctx, type, id);
      } catch (error) {
        if (error instanceof NotFoundError) {
          sourceResults = [];
        } else {
          throw error;
        }
      }

      await sourceResultCache.set<SourceResult[]>(cacheKey, sourceResults, sourceResultCacheTtl(sourceResults, this.ttl));
    }

    if (this.countryCodes.includes(CountryCode.multi)) {
      return sourceResults;
    }

    return sourceResults.filter(sourceResult => sourceResult.meta.countryCodes?.some(countryCode => countryCode in ctx.config));
  }
}
