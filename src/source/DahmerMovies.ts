import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode, Format } from '../types';
import { envGet, Fetcher, getTmdbId, getTmdbNameAndYear, Id } from '../utils';
import { Source, SourceResult } from './Source';

const DAHMER_MOVIES_API = 'https://a.111477.xyz';
const DAHMER_WORKER_API = 'https://p.111477.xyz/bulk?u=';

const REQUEST_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Referer': `${DAHMER_MOVIES_API}/`,
};

interface DahmerLink {
  text: string;
  href: string;
  size: string;
}

export class DahmerMovies extends Source {
  public readonly id = 'dahmermovies';

  public readonly label = 'DahmerMovies';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = DAHMER_MOVIES_API;

  public override readonly ttl = 43200000; // 12h

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  protected override get cacheNamespace(): string {
    return `${this.id}_v1`;
  }

  public async handleInternal(ctx: Context, _type: ContentType, id: Id): Promise<SourceResult[]> {
    if (!envGet('TMDB_ACCESS_TOKEN')) {
      return [];
    }

    const tmdbId = await getTmdbId(ctx, this.fetcher, id);

    let title: string;
    let year: string;
    try {
      const [name, releaseYear] = await getTmdbNameAndYear(ctx, this.fetcher, tmdbId);
      title = name;
      year = String(releaseYear);
    } catch {
      return [];
    }

    const dir = await this.fetchDirectory(ctx, title, year, tmdbId.season);
    if (!dir) {
      return [];
    }

    let paths = this.parseLinks(dir.html);

    // For TV, filter to the specific episode when possible
    if (tmdbId.season !== undefined && tmdbId.episode !== undefined) {
      const epStr = String(tmdbId.episode).padStart(2, '0');
      const seStr = String(tmdbId.season).padStart(2, '0');
      const epFiltered = paths.filter((p) => {
        const name = p.text.toLowerCase();
        return name.includes(`s${seStr}e${epStr}`) || name.includes(`e${epStr}`);
      });
      if (epFiltered.length > 0) {
        paths = epFiltered;
      }
    }

    // Sort 4K first
    paths.sort((a, b) => (/2160p|4k/i.test(b.text) ? 1 : 0) - (/2160p|4k/i.test(a.text) ? 1 : 0));

    return paths.slice(0, 5).map((path) => {
      const directUrl = this.resolveDirectUrl(path.href, dir.dirUrl);
      const language = this.detectLanguage(title, path.text);
      const fileFormat = this.detectFormat(path.text);
      const resolution = this.detectResolution(path.text);
      const info = this.cleanInfo(path.text);

      return {
        url: new URL(DAHMER_WORKER_API + encodeURI(directUrl)),
        meta: { countryCodes: [CountryCode.multi] },
        resolved: {
          format: fileFormat === 'M3U8' ? Format.hls : Format.mp4,
          label: `DahmerMovies ${resolution} | ${language} | ${path.size} | ${fileFormat} | ${info}`,
          requestHeaders: {
            'User-Agent': REQUEST_HEADERS['User-Agent'],
            'Referer': `${DAHMER_MOVIES_API}/`,
            'Accept': '*/*',
            'Range': 'bytes=0-',
          },
        },
      };
    });
  }

  private async fetchDirectory(ctx: Context, title: string, year: string, season?: number): Promise<{ html: string; dirUrl: string } | null> {
    const cleanTitle = title.replace(/:/g, '');
    const variants = season !== undefined
      ? [
          `/tvs/${encodeURIComponent(cleanTitle)}/Season%20${season < 10 ? '0' + season : season}/`,
          `/tvs/${encodeURIComponent(cleanTitle)}/Season%20${season}/`,
        ]
      : [`/movies/${encodeURIComponent(`${cleanTitle} (${year})`)}/`];

    for (const variant of variants) {
      try {
        const url = new URL(variant, DAHMER_MOVIES_API);
        const html = await this.fetcher.text(ctx, url, {
          headers: REQUEST_HEADERS,
          timeout: 10000,
        });
        if (html) {
          return { html, dirUrl: url.href };
        }
      } catch {
        // try next variant
      }
    }

    return null;
  }

  private parseLinks(html: string): DahmerLink[] {
    const links: DahmerLink[] = [];
    const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    let match;

    while ((match = rowRegex.exec(html)) !== null) {
      const rowContent = match[1];
      if (!rowContent) {
        continue;
      }

      const linkMatch = rowContent.match(/<a[^>]*href=["']([^"']*)["'][^>]*>([^<]*)<\/a>/i);
      const sizeMatch = rowContent.match(/<td[^>]*>(\d+(?:\.\d+)?\s?[KMGT]B)<\/td>/i);

      if (!linkMatch) {
        continue;
      }

      const href = linkMatch[1] ?? '';
      const text = (linkMatch[2] ?? '').trim();
      const size = sizeMatch?.[1]?.trim() ?? 'N/A';

      if (text && href !== '../' && /\.(mkv|mp4|avi|webm|m3u8)$/i.test(text)) {
        links.push({ text, href, size });
      }
    }

    return links;
  }

  private resolveDirectUrl(href: string, dirUrl: string): string {
    let directUrl: string;

    if (href.startsWith('http')) {
      directUrl = href;
    } else if (href.includes('/movies/') || href.includes('/tvs/')) {
      directUrl = DAHMER_MOVIES_API + (href.startsWith('/') ? '' : '/') + href;
    } else {
      directUrl = dirUrl + href;
    }

    return decodeURI(directUrl.replace(/([^:]\/)\/+/g, '$1'));
  }

  private detectLanguage(title: string, fileName: string): string {
    const isMulti = /\b(HIN|TAM|TEL|Multi|Dual|DUB|Multi-Audio|MULTI)\b/i.test(fileName);
    const hasEngTag = /\b(Eng|English)\b/i.test(fileName);
    const isEnglishTitle = /^[a-zA-Z0-9\s?!\-:]+$/.test(title);

    if (isMulti) {
      return 'Multi Audio';
    }
    if (isEnglishTitle && hasEngTag) {
      return 'English';
    }

    return 'Original';
  }

  private detectFormat(fileName: string): string {
    const formatMatch = fileName.match(/\.(mkv|mp4|m3u8|avi|webm)$/i);
    return formatMatch?.[1]?.toUpperCase() ?? 'LINK';
  }

  private detectResolution(fileName: string): string {
    const match = fileName.match(/\b(2160p|1080p|720p|4[Kk])\b/);
    return match?.[0] ?? '1080p';
  }

  private cleanInfo(fileName: string): string {
    return fileName
      .replace(/\.(mkv|mp4|avi|webm|m3u8)$/i, '')
      .replace(/[[\]()._-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
