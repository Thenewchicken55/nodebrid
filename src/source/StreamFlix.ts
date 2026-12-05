import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode, Format } from '../types';
import { Fetcher, getTmdbId, Id } from '../utils';
import { Source, SourceResult } from './Source';

interface StreamFlixDataItem {
  tmdb: string;
  moviename: string;
  movielink?: string;
  moviekey: string;
}

interface StreamFlixDataResponse {
  data: StreamFlixDataItem[];
}

interface StreamFlixConfig {
  download: string[];
}

interface StreamFlixEpisode {
  link?: string;
  name?: string;
}

const API_BASE = 'https://api.streamflix.app';
const FIREBASE_BASE = 'https://chilflix-410be-default-rtdb.asia-southeast1.firebasedatabase.app';
const DATA_TTL = 43200000; // 12h
const CONFIG_TTL = 1800000; // 30min
const EPISODES_TTL = 3600000; // 1h

let dataCache: { items: StreamFlixDataItem[]; ts: number } | null = null;
let configCache: { config: StreamFlixConfig; ts: number } | null = null;
const episodesCache = new Map<string, { episodes: Record<number, StreamFlixEpisode>; ts: number }>();

const REQUEST_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
  'Accept': 'application/json, */*',
  'Accept-Language': 'en-US,en;q=0.9',
};

export class StreamFlix extends Source {
  public readonly id = 'streamflix';

  public readonly label = 'StreamFlix';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://streamflix.app';

  public override readonly ttl = DATA_TTL;

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  protected override get cacheNamespace(): string {
    return `${this.id}_v1`;
  }

  public async handleInternal(ctx: Context, _type: ContentType, id: Id): Promise<SourceResult[]> {
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);

    const [items, config] = await Promise.all([this.getData(ctx), this.getConfig(ctx)]);

    const match = items.find(item => item.tmdb === String(tmdbId.id));
    if (!match) {
      return [];
    }

    const bases = this.downloadBases(config);
    if (bases.length === 0) {
      return [];
    }

    if (!tmdbId.season) {
      if (!match.movielink) {
        return [];
      }

      return bases.map((base, i) => ({
        url: new URL(match.movielink as string, base),
        meta: { countryCodes: [CountryCode.multi] },
        resolved: {
          format: Format.mp4,
          label: `StreamFlix${i > 0 ? ` Mirror ${i}` : ''} | ${match.moviename}`,
          requestHeaders: REQUEST_HEADERS,
        },
      }));
    }

    if (!tmdbId.episode) {
      return [];
    }

    try {
      const episodes = await this.getEpisodes(ctx, match.moviekey, tmdbId.season);
      const ep = episodes[tmdbId.episode - 1] || episodes[tmdbId.episode];

      if (ep && ep.link) {
        return bases.map((base, i) => ({
          url: new URL(ep.link as string, base),
          meta: { countryCodes: [CountryCode.multi] },
          resolved: {
            format: Format.mp4,
            label: `StreamFlix${i > 0 ? ` Mirror ${i}` : ''} | ${match.moviename} S${tmdbId.season}E${tmdbId.episode}${ep.name ? ` • ${ep.name}` : ''}`,
            requestHeaders: REQUEST_HEADERS,
          },
        }));
      }
    } catch {
      // Firebase fetch failed, return empty
    }

    return [];
  }

  private async getData(ctx: Context): Promise<StreamFlixDataItem[]> {
    if (dataCache && Date.now() - dataCache.ts < DATA_TTL) {
      return dataCache.items;
    }

    const url = new URL('/data.json', API_BASE);
    const response = await this.fetcher.json(ctx, url, { headers: REQUEST_HEADERS, timeout: 20000 }) as StreamFlixDataResponse;
    const items = response.data || [];
    dataCache = { items, ts: Date.now() };
    return items;
  }

  private async getConfig(ctx: Context): Promise<StreamFlixConfig> {
    if (configCache && Date.now() - configCache.ts < CONFIG_TTL) {
      return configCache.config;
    }

    const url = new URL('/config/config-streamflixapp.json', API_BASE);
    const config = await this.fetcher.json(ctx, url, { headers: REQUEST_HEADERS, timeout: 8000 }) as StreamFlixConfig;
    configCache = { config, ts: Date.now() };
    return config;
  }

  private async getEpisodes(ctx: Context, movieKey: string, season: number): Promise<Record<number, StreamFlixEpisode>> {
    const cacheKey = `${movieKey}:${season}`;
    const cached = episodesCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < EPISODES_TTL) {
      return cached.episodes;
    }

    const url = new URL(`/Data/${movieKey}/seasons/${season}/episodes.json`, FIREBASE_BASE);
    const raw = await this.fetcher.json(ctx, url, { headers: REQUEST_HEADERS, timeout: 10000 }) as Record<string, StreamFlixEpisode>;

    const episodes: Record<number, StreamFlixEpisode> = {};
    for (const [k, v] of Object.entries(raw)) {
      episodes[parseInt(k, 10)] = v;
    }

    episodesCache.set(cacheKey, { episodes, ts: Date.now() });
    return episodes;
  }

  private downloadBases(config: StreamFlixConfig): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const url of config.download || []) {
      if (url && !seen.has(url)) {
        seen.add(url);
        out.push(url);
      }
    }
    return out;
  }
}
