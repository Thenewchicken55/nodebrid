import { MetaDetail } from 'stremio-addon-sdk';
import { CatalogList, CatalogType, Context } from '../types';
import { CustomRequestConfig, Fetcher } from './Fetcher';

export interface CinemetaMetaPartial {
  id: string;
  name?: string;
  poster?: string;
  posterShape?: 'regular' | 'square';
  background?: string;
  description?: string;
  releaseInfo?: string;
  imdbRating?: string;
  genres?: string[];
}

interface CinemetaCatalogResponsePartial {
  metas: CinemetaMetaPartial[];
}

export const CINEMETA_BASE_URL = 'https://v3-cinemeta.strem.io';

/**
 * Cinemeta's public catalogs have no keyless equivalent of TMDB's trending / popular / top rated
 * lists, so the closest public list backs each of them when no TMDB token is configured.
 */
export const CINEMETA_LISTS: Record<Exclude<CatalogList, 'search'>, string> = {
  trending: 'year',
  popular: 'top',
  top_rated: 'imdbRating',
};

const CINEMETA_SEARCH_LIST = 'top';

export const cinemetaCatalogUrl = (type: CatalogType, list: CatalogList, skip: number, search?: string): URL => {
  const catalogId = list === 'search' ? CINEMETA_SEARCH_LIST : CINEMETA_LISTS[list];

  const extra: string[] = [];
  if (search) {
    extra.push(`search=${encodeURIComponent(search)}`);
  }
  if (skip > 0) {
    extra.push(`skip=${skip}`);
  }

  const suffix = extra.length ? `/${extra.join('&')}` : '';

  return new URL(`${CINEMETA_BASE_URL}/catalog/${type}/${catalogId}${suffix}.json`);
};

export const toCinemetaMetaPreview = (type: CatalogType, meta: CinemetaMetaPartial): MetaDetail | undefined => {
  if (!/^tt\d+$/.test(meta.id) || !meta.name) {
    return undefined;
  }

  return {
    id: meta.id,
    type,
    name: meta.name,
    ...(meta.poster && {
      poster: meta.poster,
      posterShape: meta.posterShape ?? 'regular' as const,
    }),
    ...(meta.background && { background: meta.background }),
    ...(meta.description && { description: meta.description }),
    ...(meta.releaseInfo && { releaseInfo: meta.releaseInfo }),
    ...(meta.imdbRating && { imdbRating: meta.imdbRating }),
    ...(meta.genres?.length && { genres: meta.genres }),
  };
};

export const getCinemetaCatalogPage = async (
  ctx: Context,
  fetcher: Fetcher,
  type: CatalogType,
  list: CatalogList,
  skip: number,
  search?: string,
): Promise<MetaDetail[]> => {
  const config: CustomRequestConfig = {
    queueLimit: 20,
  };

  const response = await fetcher.json(ctx, cinemetaCatalogUrl(type, list, skip, search), config) as CinemetaCatalogResponsePartial;

  return (response.metas ?? [])
    .map(meta => toCinemetaMetaPreview(type, meta))
    .filter((meta): meta is MetaDetail => meta !== undefined);
};
