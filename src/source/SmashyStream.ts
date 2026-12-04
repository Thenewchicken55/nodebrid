import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, Id, TmdbId } from '../utils';
import { verifiedEmbedResult } from './embed-helper';
import { Source, SourceResult } from './Source';

export class SmashyStream extends Source {
  public readonly id = 'smashystream';

  public readonly label = 'SmashyStream';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://embed.smashystream.com';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const url = new URL('/playere.php', this.baseUrl);
    url.searchParams.set(id instanceof TmdbId ? 'tmdb' : 'imdb', `${id.id}`);
    if (id.season) {
      url.searchParams.set('season', `${id.season}`);
      url.searchParams.set('episode', `${id.episode}`);
    }

    return verifiedEmbedResult(ctx, this.fetcher, url);
  };
}
