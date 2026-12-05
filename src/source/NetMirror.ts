import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode, Format, SubtitleTrack } from '../types';
import { Fetcher, getTmdbId, Id } from '../utils';
import { Source, SourceResult } from './Source';

const API_BASE = 'https://net27.cc';
const STREAM_REFERER = 'https://videodownloader.site/';

const UA_POOL = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 Edg/122.0.0.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4.1 Safari/605.1.15',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:124.0) Gecko/20100101 Firefox/124.0',
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.82 Mobile Safari/537.36',
] as const;

const ACCEPT_LANG_POOL = [
  'en-US,en;q=0.9',
  'en-GB,en;q=0.9',
  'en-IN,en;q=0.9,hi;q=0.7',
  'en-US,en;q=0.8,es;q=0.5',
] as const;

let uaIndex = 0;
let langIndex = 0;

const nextUA = (): string => UA_POOL[uaIndex++ % UA_POOL.length] ?? '';
const nextLang = (): string => ACCEPT_LANG_POOL[langIndex++ % ACCEPT_LANG_POOL.length] ?? '';

interface NetMirrorCaption {
  url?: string;
  lang?: string;
  name?: string;
}

interface NetMirrorStream {
  url?: string;
  resolution?: string;
}

interface NetMirrorResponse {
  ok?: boolean;
  streams?: NetMirrorStream[];
  mp4?: string;
  captions?: NetMirrorCaption[];
}

export class NetMirror extends Source {
  public readonly id = 'netmirror';

  public readonly label = 'NetMirror';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = API_BASE;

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
    const tmdbId = await getTmdbId(ctx, this.fetcher, id);

    const url = type === 'series'
      ? new URL(`/api/embed-tmdb/${tmdbId.id}?type=tv&se=${tmdbId.season}&ep=${tmdbId.episode}`, API_BASE)
      : new URL(`/api/embed-tmdb/${tmdbId.id}`, API_BASE);

    try {
      const response = await this.fetcher.json(ctx, url, {
        headers: {
          'Accept': 'application/json, text/plain, */*',
          'Referer': `${API_BASE}/`,
          'User-Agent': nextUA(),
          'Accept-Language': nextLang(),
        },
        timeout: 20000,
      }) as NetMirrorResponse;

      if (response.ok !== true) {
        return [];
      }

      const subtitles = this.parseSubtitles(response.captions, API_BASE);
      const headers = { 'Referer': STREAM_REFERER, 'User-Agent': nextUA() };

      const results: SourceResult[] = [];

      // Process individual streams
      for (const stream of response.streams || []) {
        if (stream.url) {
          results.push({
            url: new URL(stream.url),
            meta: { countryCodes: [CountryCode.multi] },
            resolved: {
              format: Format.mp4,
              label: `NetMirror | Netflix ${stream.resolution ? `${stream.resolution}p` : 'Auto'}`,
              requestHeaders: headers,
              ...(subtitles.length > 0 && { subtitles }),
            },
          });
        }
      }

      // Fallback to mp4 if no streams
      if (results.length === 0 && response.mp4) {
        results.push({
          url: new URL(response.mp4),
          meta: { countryCodes: [CountryCode.multi] },
          resolved: {
            format: Format.mp4,
            label: 'NetMirror | Netflix Auto',
            requestHeaders: headers,
            ...(subtitles.length > 0 && { subtitles }),
          },
        });
      }

      return results;
    } catch {
      return [];
    }
  }

  private parseSubtitles(captions: NetMirrorCaption[] | undefined, baseUrl: string): SubtitleTrack[] {
    if (!captions) {
      return [];
    }

    return captions.flatMap((caption) => {
      if (!caption.url) {
        return [];
      }

      const url = caption.url.startsWith('/') ? new URL(caption.url, baseUrl) : new URL(caption.url);

      return [{
        url: url.href,
        language: caption.lang || 'en',
        label: caption.name || 'English',
      }];
    });
  }
}
