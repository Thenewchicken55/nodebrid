import { ContentType } from 'stremio-addon-sdk';
import { NotFoundError } from '../error';
import { Context, CountryCode, Format } from '../types';
import { envGet, Fetcher, getTmdbId, Id } from '../utils';
import { Source, SourceResult } from './Source';

export const DEFAULT_VYLA_PROVIDERS = ['vidlink', 'vidzee', 'netmirror', 'showbox', 'vidapi'];

export interface VylaProvider {
  key: string;
  label: string;
  disabled?: boolean;
}

export interface VylaStream {
  url: string;
  quality?: string;
  type?: string;
  headers?: Record<string, string>;
}

export interface VylaClient {
  getSources(excludeDisabled?: boolean): VylaProvider[];
  getStream(key: string, id: string, season?: number | null, episode?: number | null, clientIP?: string): Promise<VylaStream | { allUrls: VylaStream[] } | null>;
}

type VylaSdkConstructor = new (options: { tmdbApiKey: string }) => VylaClient;

export type VylaSdkLoader = () => Promise<{ default: VylaSdkConstructor }>;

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

    return candidates.map(candidate => this.toSourceResult(candidate));
  };

  private toSourceResult(stream: VylaStream): SourceResult {
    const url = new URL(stream.url);
    const height = heightFromQuality(stream.quality);

    return {
      url,
      meta: { countryCodes: [CountryCode.multi] },
      resolved: {
        format: stream.type === 'hls' ? Format.hls : Format.mp4,
        label: this.provider.label,
        ...(height !== undefined && { height }),
        ...(stream.headers !== undefined && { requestHeaders: stream.headers }),
      },
    };
  };
}

export const createVylaClient = async (loadSdk: VylaSdkLoader = loadVylaSdk): Promise<VylaClient | undefined> => {
  const tmdbApiKey = envGet('VYLA_TMDB_API_KEY');

  if (!tmdbApiKey || envGet('VYLA_ENABLED') === 'off') {
    return undefined;
  }

  const { default: VylaSDK } = await loadSdk();

  return new VylaSDK({ tmdbApiKey });
};

export const createVylaSources = async (fetcher: Fetcher, loadSdk?: VylaSdkLoader): Promise<Source[]> => {
  const requestedProviders = (envGet('VYLA_PROVIDERS') ?? '').split(',').map(provider => provider.trim()).filter(Boolean);
  const requested = requestedProviders.length ? requestedProviders : DEFAULT_VYLA_PROVIDERS;

  const client = await createVylaClient(loadSdk);

  if (!client) {
    return [];
  }

  const available = client.getSources(false);

  return requested
    .map(key => available.find(provider => provider.key === key))
    .filter((provider): provider is VylaProvider => provider !== undefined && !provider.disabled)
    .map(provider => new Vyla(fetcher, client, provider));
};
