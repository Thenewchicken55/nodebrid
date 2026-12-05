import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode, Format } from '../types';
import { Fetcher, getImdbId, Id, TmdbId } from '../utils';
import { Source, SourceResult } from './Source';

const STREAM_API = 'https://streamdata.vaplayer.ru/api.php';
const PLAYER_ORIGIN = 'https://nextgencloudfabric.com';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

interface VaPlayerResponse {
  status_code: string | number;
  error?: string;
  data?: {
    stream_urls: string[];
  };
}

export class VaPlayer extends Source {
  public readonly id = 'vaplayer';

  public readonly label = 'VaPlayer';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://vaplayer.ru';

  public override readonly ttl = 43200000; // 12h

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  protected override get cacheNamespace(): string {
    return `${this.id}_v1`;
  }

  public async handleInternal(ctx: Context, type: ContentType, id: Id): Promise<SourceResult[]> {
    if (!(id instanceof TmdbId)) {
      return [];
    }

    const imdbId = await getImdbId(ctx, this.fetcher, id);
    if (!imdbId || !imdbId.id?.startsWith('tt')) {
      return [];
    }

    const streamUrls = id.season !== undefined && id.episode !== undefined
      ? await this.fetchStreamUrls(ctx, imdbId.id, 'tv', id.season, id.episode)
      : await this.fetchStreamUrls(ctx, imdbId.id, 'movie');

    return streamUrls.map((url, i) => ({
      url: new URL(url),
      meta: { countryCodes: [CountryCode.multi] },
      resolved: {
        format: Format.hls,
        label: `VaPlayer ${type === 'series' ? `S${id.season}E${id.episode} ` : ''}HLS ${i + 1}`,
        requestHeaders: {
          'Referer': `${PLAYER_ORIGIN}/`,
          'Origin': PLAYER_ORIGIN,
          'User-Agent': USER_AGENT,
        },
      },
    }));
  }

  private async fetchStreamUrls(ctx: Context, imdb: string, type: string, season?: number, episode?: number): Promise<string[]> {
    const params = new URLSearchParams({ imdb, type });
    if (type === 'tv' && season !== undefined && episode !== undefined) {
      params.set('season', String(season));
      params.set('episode', String(episode));
    }

    const url = new URL(`${STREAM_API}?${params.toString()}`);
    const referer = type === 'tv'
      ? `${PLAYER_ORIGIN}/embed/tv/${imdb}/${season}/${episode}`
      : `${PLAYER_ORIGIN}/embed/movie/${imdb}`;

    try {
      const response = await this.fetcher.json(ctx, url, {
        headers: {
          'User-Agent': USER_AGENT,
          'Referer': referer,
          'Origin': PLAYER_ORIGIN,
        },
        timeout: 12000,
      }) as VaPlayerResponse;

      if (response.status_code !== '200' && response.status_code !== 200) {
        return [];
      }

      return (response.data?.stream_urls) || [];
    } catch {
      return [];
    }
  }
}
