import { MetaDetail } from 'stremio-addon-sdk';
import { CatalogType, TmdbListItem } from '../types';

export interface CatalogDefinition {
  id: string;
  type: CatalogType;
  name: string;
  list: 'trending' | 'popular' | 'top_rated' | 'search';
}

export const CATALOGS: CatalogDefinition[] = [
  { id: 'nodebrid-trending-movies', type: 'movie', name: 'Trending Movies', list: 'trending' },
  { id: 'nodebrid-popular-movies', type: 'movie', name: 'Popular Movies', list: 'popular' },
  { id: 'nodebrid-top-rated-movies', type: 'movie', name: 'Top Rated Movies', list: 'top_rated' },
  { id: 'nodebrid-trending-series', type: 'series', name: 'Trending Series', list: 'trending' },
  { id: 'nodebrid-popular-series', type: 'series', name: 'Popular Series', list: 'popular' },
  { id: 'nodebrid-top-rated-series', type: 'series', name: 'Top Rated Series', list: 'top_rated' },
  { id: 'nodebrid-search-movies', type: 'movie', name: 'Search Movies', list: 'search' },
  { id: 'nodebrid-search-series', type: 'series', name: 'Search Series', list: 'search' },
];

export const CATALOG_PAGE_SIZE = 20;

const GENRES: Record<number, string> = {
  12: 'Adventure',
  14: 'Fantasy',
  16: 'Animation',
  18: 'Drama',
  27: 'Horror',
  28: 'Action',
  35: 'Comedy',
  36: 'History',
  37: 'Western',
  53: 'Thriller',
  80: 'Crime',
  99: 'Documentary',
  878: 'Science Fiction',
  9648: 'Mystery',
  10402: 'Music',
  10749: 'Romance',
  10751: 'Family',
  10752: 'War',
  10759: 'Action & Adventure',
  10762: 'Kids',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
  10770: 'TV Movie',
};

export const genresFromIds = (genreIds?: number[]): string[] => {
  const names = (genreIds ?? [])
    .map(genreId => GENRES[genreId])
    .filter((name): name is string => name !== undefined);

  return [...new Set(names)];
};

export const toMetaPreview = (type: CatalogType, item: TmdbListItem, imdbId: string): MetaDetail => {
  const name = item.title ?? item.name ?? '';
  const releaseDate = item.release_date ?? item.first_air_date ?? '';
  const genres = genresFromIds(item.genre_ids);

  return {
    id: imdbId,
    type,
    name,
    ...(item.poster_path && {
      poster: `https://image.tmdb.org/t/p/w500${item.poster_path}`,
      posterShape: 'regular' as const,
    }),
    ...(item.backdrop_path && { background: `https://image.tmdb.org/t/p/w780${item.backdrop_path}` }),
    ...(item.overview && { description: item.overview }),
    ...(releaseDate && { releaseInfo: releaseDate.slice(0, 4) }),
    ...(item.vote_average && { imdbRating: item.vote_average.toFixed(1) }),
    ...(genres.length && { genres }),
  };
};
