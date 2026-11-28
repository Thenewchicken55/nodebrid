import { Context } from '../types';
import { cinemetaCatalogUrl, getCinemetaCatalogPage, toCinemetaMetaPreview } from './cinemeta';
import { Fetcher } from './Fetcher';

const ctx = {
  hostUrl: new URL('https://example.test'),
  id: 'test',
  config: {},
} as Context;

const fetcherWith = (response: unknown) => {
  const json = jest.fn().mockResolvedValue(response);

  return { fetcher: { json } as unknown as Fetcher, json };
};

describe('cinemetaCatalogUrl', () => {
  test('maps each catalog list to its public Cinemeta catalog', () => {
    expect(cinemetaCatalogUrl('movie', 'trending', 0).href).toBe('https://v3-cinemeta.strem.io/catalog/movie/year.json');
    expect(cinemetaCatalogUrl('movie', 'popular', 0).href).toBe('https://v3-cinemeta.strem.io/catalog/movie/top.json');
    expect(cinemetaCatalogUrl('series', 'top_rated', 0).href).toBe('https://v3-cinemeta.strem.io/catalog/series/imdbRating.json');
  });

  test('uses the popular catalog for search and encodes the query', () => {
    expect(cinemetaCatalogUrl('series', 'search', 0, 'the office').href)
      .toBe('https://v3-cinemeta.strem.io/catalog/series/top/search=the%20office.json');
  });

  test('appends skip after the query', () => {
    expect(cinemetaCatalogUrl('movie', 'search', 40, 'dune').href)
      .toBe('https://v3-cinemeta.strem.io/catalog/movie/top/search=dune&skip=40.json');
    expect(cinemetaCatalogUrl('movie', 'popular', 20).href)
      .toBe('https://v3-cinemeta.strem.io/catalog/movie/top/skip=20.json');
  });
});

describe('toCinemetaMetaPreview', () => {
  test('maps a complete Cinemeta meta', () => {
    expect(toCinemetaMetaPreview('movie', {
      id: 'tt0111161',
      name: 'The Shawshank Redemption',
      poster: 'https://images.metahub.space/poster/medium/tt0111161/img',
      posterShape: 'square',
      background: 'https://images.metahub.space/background/medium/tt0111161/img',
      description: 'Framed in the 1940s for the double murder of his wife.',
      releaseInfo: '1994',
      imdbRating: '9.3',
      genres: ['Drama', 'Crime'],
    })).toStrictEqual({
      id: 'tt0111161',
      type: 'movie',
      name: 'The Shawshank Redemption',
      poster: 'https://images.metahub.space/poster/medium/tt0111161/img',
      posterShape: 'square',
      background: 'https://images.metahub.space/background/medium/tt0111161/img',
      description: 'Framed in the 1940s for the double murder of his wife.',
      releaseInfo: '1994',
      imdbRating: '9.3',
      genres: ['Drama', 'Crime'],
    });
  });

  test('defaults the poster shape and drops missing fields', () => {
    expect(toCinemetaMetaPreview('series', {
      id: 'tt0903747',
      name: 'Breaking Bad',
      poster: 'https://images.metahub.space/poster/medium/tt0903747/img',
    })).toStrictEqual({
      id: 'tt0903747',
      type: 'series',
      name: 'Breaking Bad',
      poster: 'https://images.metahub.space/poster/medium/tt0903747/img',
      posterShape: 'regular',
    });
  });

  test('drops metas without an IMDb ID or a name', () => {
    expect(toCinemetaMetaPreview('movie', { id: 'tmdb:1234', name: 'Not IMDb' })).toBeUndefined();
    expect(toCinemetaMetaPreview('movie', { id: 'tt0111161' })).toBeUndefined();
  });
});

describe('getCinemetaCatalogPage', () => {
  test('requests the catalog and returns only valid Stremio metas', async () => {
    const { fetcher, json } = fetcherWith({
      metas: [
        { id: 'tt0111161', name: 'The Shawshank Redemption', releaseInfo: '1994' },
        { id: 'tmdb:1234', name: 'Dropped' },
      ],
    });

    await expect(getCinemetaCatalogPage(ctx, fetcher, 'movie', 'popular', 0)).resolves.toStrictEqual([{
      id: 'tt0111161',
      type: 'movie',
      name: 'The Shawshank Redemption',
      releaseInfo: '1994',
    }]);

    const url = json.mock.calls[0]?.[1] as URL;
    expect(url.host).toBe('v3-cinemeta.strem.io');
    expect(url.pathname).toBe('/catalog/movie/top.json');
  });

  test('returns no metas for an empty response', async () => {
    const { fetcher } = fetcherWith({});

    await expect(getCinemetaCatalogPage(ctx, fetcher, 'series', 'top_rated', 0)).resolves.toStrictEqual([]);
  });
});
