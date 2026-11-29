import { ContentType } from 'stremio-addon-sdk';
import { Context, CountryCode } from '../types';
import { Id } from '../utils';
import { Source, SourceResult } from './Source';

export class VidNest extends Source {
  public readonly id = 'vidnest';

  public readonly label = 'VidNest';

  public readonly contentTypes: ContentType[] = ['movie', 'series'];

  public readonly countryCodes: CountryCode[] = [CountryCode.multi];

  public readonly baseUrl = 'https://vidnest.pro';

  public async handleInternal(_ctx: Context, _type: string, id: Id): Promise<SourceResult[]> {
    const url = id.season
      ? new URL(`/tv/${id.id}/${id.season}/${id.episode}`, this.baseUrl)
      : new URL(`/movie/${id.id}`, this.baseUrl);

    return [{ url, meta: { countryCodes: [CountryCode.multi] } }];
  };
}
