import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, Id } from '../utils';
import { verifiedEmbedResult } from './embed-helper';
import { Source, SourceResult } from './Source';

export class MoviesApi extends Source {
  public readonly id = 'moviesapi';

  public readonly label = 'MoviesAPI';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://moviesapi.to';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const url = id.season
      ? new URL(`/tv/${id.id}-${id.season}-${id.episode}`, this.baseUrl)
      : new URL(`/movie/${id.id}`, this.baseUrl);

    return verifiedEmbedResult(ctx, this.fetcher, url);
  };
}
