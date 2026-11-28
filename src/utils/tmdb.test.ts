import { createTestContext } from '../test';
import { FetcherMock } from './FetcherMock';
import { ImdbId, TmdbId } from './id';
import { findImdbId, getImdbIdFromTmdbId, getTmdbCatalogPage, getTmdbIdFromImdbId, searchTmdbPage } from './tmdb';

const fetcher = new FetcherMock(`${__dirname}/__fixtures__/tmdb`);
const ctx = createTestContext();

describe('getTmdbIdFromImdbId', () => {
  test('caches movie and series matches separately', async () => {
    const json = jest.spyOn(fetcher, 'json').mockResolvedValue({ movie_results: [{ id: 1001 }], tv_results: [{ id: 1002 }] });
    const movie = new ImdbId('tt8855223', undefined, undefined);
    const episode = new ImdbId('tt8855223', 1, 2);
    try {
      await expect(getTmdbIdFromImdbId(ctx, fetcher, movie)).resolves.toEqual(new TmdbId(1001, undefined, undefined));
      await expect(getTmdbIdFromImdbId(ctx, fetcher, episode)).resolves.toEqual(new TmdbId(1002, 1, 2));
      await expect(getTmdbIdFromImdbId(ctx, fetcher, movie)).resolves.toEqual(new TmdbId(1001, undefined, undefined));
      expect(json).toHaveBeenCalledTimes(2);
    } finally {
      json.mockRestore();
    }
  });

  test('series', async () => {
    const results = await Promise.all([
      getTmdbIdFromImdbId(ctx, fetcher, new ImdbId('tt2085059', 2, 4)),
      getTmdbIdFromImdbId(ctx, fetcher, new ImdbId('tt2085059', 2, 4)),
    ]);
    expect(results[0]).toBeInstanceOf(TmdbId);
    expect(results[0]).toHaveProperty('id', 42009);
    expect(results[0]).toHaveProperty('season', 2);
    expect(results[0]).toHaveProperty('episode', 4);

    // from cache
    const tmdbId = await getTmdbIdFromImdbId(ctx, fetcher, new ImdbId('tt2085059', 2, 4));
    expect(tmdbId).toBeInstanceOf(TmdbId);
    expect(tmdbId).toHaveProperty('id', 42009);
    expect(tmdbId).toHaveProperty('season', 2);
    expect(tmdbId).toHaveProperty('episode', 4);
  });

  test('movie', async () => {
    const results = await Promise.all([
      getTmdbIdFromImdbId(ctx, fetcher, new ImdbId('tt29141112', undefined, undefined)),
      getTmdbIdFromImdbId(ctx, fetcher, new ImdbId('tt29141112', undefined, undefined)),
    ]);

    expect(results[0]).toBeInstanceOf(TmdbId);
    expect(results[0]).toHaveProperty('id', 931944);
    expect(results[0]).toHaveProperty('season', undefined);
    expect(results[0]).toHaveProperty('episode', undefined);

    // from cache
    const tmdbId = await getTmdbIdFromImdbId(ctx, fetcher, new ImdbId('tt29141112', undefined, undefined));
    expect(tmdbId).toBeInstanceOf(TmdbId);
    expect(tmdbId).toHaveProperty('id', 931944);
    expect(tmdbId).toHaveProperty('season', undefined);
    expect(tmdbId).toHaveProperty('episode', undefined);
  });

  test('throws with invalid imdb id', async () => {
    await expect(getTmdbIdFromImdbId(ctx, fetcher, new ImdbId('tt12345678', 1, 1))).rejects.toThrow('Could not get TMDB ID of IMDb ID "tt12345678"');
  });

  test('uses the series match for a season-zero IMDb episode', async () => {
    const json = jest.spyOn(fetcher, 'json').mockResolvedValue({ movie_results: [{ id: 2001 }], tv_results: [{ id: 2002 }] });
    try {
      await expect(getTmdbIdFromImdbId(ctx, fetcher, new ImdbId('tt8855226', 0, 3))).resolves.toEqual(new TmdbId(2002, 0, 3));
    } finally {
      json.mockRestore();
    }
  });

  test('Monsters: The Lyle and Erik Menendez Story (2024)', async () => {
    expect(await getTmdbIdFromImdbId(ctx, fetcher, new ImdbId('tt13207736', 2, 2))).toStrictEqual(new TmdbId(225634, 1, 2));
  });

  test('Monster: The Ed Gein Story (2025)', async () => {
    expect(await getTmdbIdFromImdbId(ctx, fetcher, new ImdbId('tt13207736', 3, 2))).toStrictEqual(new TmdbId(286801, 1, 2));
  });
});

describe('catalog pages', () => {
  const pageFetcher = new FetcherMock('/dev/null');

  const mockResponse = (response: unknown): jest.SpyInstance => jest.spyOn(pageFetcher, 'json').mockResolvedValue(response);

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('loads a trending movie page', async () => {
    const json = mockResponse({ results: [{ id: 693134, title: 'Dune: Part Two' }] });

    const items = await getTmdbCatalogPage(ctx, pageFetcher, 'movie', 'trending', 2);

    expect(items).toStrictEqual([{ id: 693134, title: 'Dune: Part Two' }]);

    const url = json.mock.calls[0]?.[1] as URL;
    expect(url.pathname).toBe('/3/trending/movie/week');
    expect(url.searchParams.get('page')).toBe('2');
  });

  test('loads a popular series page', async () => {
    const json = mockResponse({ results: [] });

    expect(await getTmdbCatalogPage(ctx, pageFetcher, 'series', 'popular', 1)).toStrictEqual([]);

    const url = json.mock.calls[0]?.[1] as URL;
    expect(url.pathname).toBe('/3/tv/popular');
  });

  test('loads a top rated movie page', async () => {
    const json = mockResponse({ results: [] });

    await getTmdbCatalogPage(ctx, pageFetcher, 'movie', 'top_rated', 1);

    expect((json.mock.calls[0]?.[1] as URL).pathname).toBe('/3/movie/top_rated');
  });

  test('searches movies', async () => {
    const json = mockResponse({ results: [{ id: 1, title: 'Dune' }] });

    const items = await searchTmdbPage(ctx, pageFetcher, 'movie', 'dune', 3);

    expect(items).toStrictEqual([{ id: 1, title: 'Dune' }]);

    const url = json.mock.calls[0]?.[1] as URL;
    expect(url.pathname).toBe('/3/search/movie');
    expect(url.searchParams.get('query')).toBe('dune');
    expect(url.searchParams.get('page')).toBe('3');
  });

  test('searches series', async () => {
    const json = mockResponse({ results: [] });

    await searchTmdbPage(ctx, pageFetcher, 'series', 'lost', 1);

    expect((json.mock.calls[0]?.[1] as URL).pathname).toBe('/3/search/tv');
  });

  test('finds the IMDb ID of a series', async () => {
    const json = mockResponse({ imdb_id: 'tt0944947' });

    expect(await findImdbId(ctx, pageFetcher, 'series', 1399)).toBe('tt0944947');

    expect((json.mock.calls[0]?.[1] as URL).pathname).toBe('/3/tv/1399/external_ids');
  });

  test('returns undefined without an IMDb ID', async () => {
    mockResponse({ imdb_id: '' });

    expect(await findImdbId(ctx, pageFetcher, 'movie', 555001)).toBeUndefined();
  });

  test('caches IMDb IDs', async () => {
    const json = mockResponse({ imdb_id: 'tt5550002' });

    expect(await findImdbId(ctx, pageFetcher, 'movie', 555002)).toBe('tt5550002');
    expect(await findImdbId(ctx, pageFetcher, 'movie', 555002)).toBe('tt5550002');

    expect(json).toHaveBeenCalledTimes(1);
    expect((json.mock.calls[0]?.[1] as URL).pathname).toBe('/3/movie/555002/external_ids');
  });
});

describe('getImdbIdFromTmdbId', () => {
  test('caches IMDb matches for a shared TMDB movie and series number separately', async () => {
    const json = jest.spyOn(fetcher, 'json')
      .mockResolvedValueOnce({ imdb_id: 'tt8855224' })
      .mockResolvedValueOnce({ imdb_id: 'tt8855225' });
    const movie = new TmdbId(885522, undefined, undefined);
    const episode = new TmdbId(885522, 1, 2);
    try {
      await expect(getImdbIdFromTmdbId(ctx, fetcher, movie)).resolves.toEqual(new ImdbId('tt8855224', undefined, undefined));
      await expect(getImdbIdFromTmdbId(ctx, fetcher, episode)).resolves.toEqual(new ImdbId('tt8855225', 1, 2));
      await expect(getImdbIdFromTmdbId(ctx, fetcher, movie)).resolves.toEqual(new ImdbId('tt8855224', undefined, undefined));
      expect(json.mock.calls.map(([, url]) => url.pathname)).toEqual(['/3/movie/885522/external_ids', '/3/tv/885522/external_ids']);
    } finally {
      json.mockRestore();
    }
  });

  test('series', async () => {
    const results = await Promise.all([
      getImdbIdFromTmdbId(ctx, fetcher, new TmdbId(42009, 2, 4)),
      getImdbIdFromTmdbId(ctx, fetcher, new TmdbId(42009, 2, 4)),
    ]);

    expect(results[0]).toBeInstanceOf(ImdbId);
    expect(results[0]).toHaveProperty('id', 'tt2085059');
    expect(results[0]).toHaveProperty('season', 2);
    expect(results[0]).toHaveProperty('episode', 4);

    // from cache
    const imdbId = await getImdbIdFromTmdbId(ctx, fetcher, new TmdbId(42009, 2, 4));
    expect(imdbId).toBeInstanceOf(ImdbId);
    expect(imdbId).toHaveProperty('id', 'tt2085059');
    expect(imdbId).toHaveProperty('season', 2);
    expect(imdbId).toHaveProperty('episode', 4);
  });

  test('movie', async () => {
    const results = await Promise.all([
      getImdbIdFromTmdbId(ctx, fetcher, new TmdbId(931944, undefined, undefined)),
      getImdbIdFromTmdbId(ctx, fetcher, new TmdbId(931944, undefined, undefined)),
    ]);

    expect(results[0]).toBeInstanceOf(ImdbId);
    expect(results[0]).toHaveProperty('id', 'tt29141112');
    expect(results[0]).toHaveProperty('season', undefined);
    expect(results[0]).toHaveProperty('episode', undefined);

    // from cache
    const imdbId = await getImdbIdFromTmdbId(ctx, fetcher, new TmdbId(931944, undefined, undefined));
    expect(imdbId).toBeInstanceOf(ImdbId);
    expect(imdbId).toHaveProperty('id', 'tt29141112');
    expect(imdbId).toHaveProperty('season', undefined);
    expect(imdbId).toHaveProperty('episode', undefined);
  });

  test('throws with invalid tmdb id', async () => {
    await expect(getImdbIdFromTmdbId(ctx, fetcher, new TmdbId(12345678, 1, 1))).rejects.toThrow(Error);
  });

  test('requests TV external IDs for a season-zero TMDB episode', async () => {
    const json = jest.spyOn(fetcher, 'json').mockResolvedValue({ imdb_id: 'tt8855226' });
    try {
      await expect(getImdbIdFromTmdbId(ctx, fetcher, new TmdbId(2002, 0, 3))).resolves.toEqual(new ImdbId('tt8855226', 0, 3));
      expect(json.mock.calls[0]?.[1].pathname).toBe('/3/tv/2002/external_ids');
    } finally {
      json.mockRestore();
    }
  });
});
