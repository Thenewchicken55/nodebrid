import { TmdbListItem } from '../types';
import { genresFromIds, toMetaPreview } from './catalog';

const fullMovie: TmdbListItem = {
  id: 693134,
  title: 'Dune: Part Two',
  release_date: '2024-02-27',
  poster_path: '/poster.jpg',
  backdrop_path: '/backdrop.jpg',
  overview: 'Paul Atreides unites with the Fremen.',
  vote_average: 8.418,
  genre_ids: [28, 12, 878],
};

describe('genresFromIds', () => {
  test('returns no genres without ids', () => {
    expect(genresFromIds()).toStrictEqual([]);
  });

  test('maps known ids only and removes duplicates', () => {
    expect(genresFromIds([28, 12, 28, 999999])).toStrictEqual(['Action', 'Adventure']);
  });
});

describe('toMetaPreview', () => {
  test('maps a complete movie', () => {
    expect(toMetaPreview('movie', fullMovie, 'tt15239678')).toStrictEqual({
      id: 'tt15239678',
      type: 'movie',
      name: 'Dune: Part Two',
      poster: 'https://image.tmdb.org/t/p/w500/poster.jpg',
      posterShape: 'regular',
      background: 'https://image.tmdb.org/t/p/w780/backdrop.jpg',
      description: 'Paul Atreides unites with the Fremen.',
      releaseInfo: '2024',
      imdbRating: '8.4',
      genres: ['Action', 'Adventure', 'Science Fiction'],
    });
  });

  test('maps a series with sparse metadata', () => {
    const series: TmdbListItem = {
      id: 1399,
      name: 'Game of Thrones',
      first_air_date: '2011-04-17',
      poster_path: null,
      backdrop_path: null,
      overview: '',
      vote_average: 0,
    };

    expect(toMetaPreview('series', series, 'tt0944947')).toStrictEqual({
      id: 'tt0944947',
      type: 'series',
      name: 'Game of Thrones',
      releaseInfo: '2011',
    });
  });

  test('falls back to an empty name and no release info', () => {
    expect(toMetaPreview('movie', { id: 1 }, 'tt0000001')).toStrictEqual({
      id: 'tt0000001',
      type: 'movie',
      name: '',
    });
  });
});
