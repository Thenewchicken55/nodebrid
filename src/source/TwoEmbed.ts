import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, Id } from '../utils';
import { verifiedEmbedResult } from './embed-helper';
import { Source, SourceResult } from './Source';

export class TwoEmbed extends Source {
  public readonly id = '2embed';

  public readonly label = '2Embed';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://www.2embed.cc';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const url = id.season
      ? new URL(`/embedtv/${id.id}&s=${id.season}&e=${id.episode}`, this.baseUrl)
      : new URL(`/embed/${id.id}`, this.baseUrl);

    return verifiedEmbedResult(ctx, this.fetcher, url);
  };
}
