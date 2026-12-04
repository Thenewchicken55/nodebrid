import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, Id, TmdbId } from '../utils';
import { verifiedEmbedResult } from './embed-helper';
import { Source, SourceResult } from './Source';

export class MultiEmbed extends Source {
  public readonly id = 'multiembed';

  public readonly label = 'MultiEmbed';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://multiembed.mov';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const url = new URL('/', this.baseUrl);
    url.searchParams.set('video_id', `${id.id}`);
    if (id instanceof TmdbId) {
      url.searchParams.set('tmdb', '1');
    }
    if (id.season) {
      url.searchParams.set('s', `${id.season}`);
      url.searchParams.set('e', `${id.episode}`);
    }

    return verifiedEmbedResult(ctx, this.fetcher, url);
  };
}
