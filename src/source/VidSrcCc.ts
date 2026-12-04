import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Fetcher, Id } from '../utils';
import { verifiedEmbedResult } from './embed-helper';
import { Source, SourceResult } from './Source';

export class VidSrcCc extends Source {
  public readonly id = 'vidsrc-cc';

  public readonly label = 'VidSrc.cc';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://vidsrc.cc';

  private readonly fetcher: Fetcher;

  public constructor(fetcher: Fetcher) {
    super();

    this.fetcher = fetcher;
  }

  public async handleInternal(ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const url = id.season
      ? new URL(`/v2/embed/tv/${id.id}/${id.season}/${id.episode}`, this.baseUrl)
      : new URL(`/v2/embed/movie/${id.id}`, this.baseUrl);

    return verifiedEmbedResult(ctx, this.fetcher, url);
  };
}
