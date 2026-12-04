import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, Id, TmdbId } from '../utils';
import { verifiedEmbedResult } from './embed-helper';
import { Source, SourceResult } from './Source';

export class PStream extends Source {
  public readonly id = 'pstream';

  public readonly label = 'P-Stream';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://iframe.pstream.org';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const prefix = id instanceof TmdbId ? 'tmdb' : 'imdb';
    const url = id.season
      ? new URL(`/embed/${prefix}-tv-${id.id}/${id.season}/${id.episode}`, this.baseUrl)
      : new URL(`/embed/${prefix}-movie-${id.id}`, this.baseUrl);

    return verifiedEmbedResult(ctx, this.fetcher, url);
  };
}
