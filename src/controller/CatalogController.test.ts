import { AddressInfo, Server } from 'node:net';
import express from 'express';
import winston from 'winston';
import { FetcherMock } from '../utils/FetcherMock';
import { CatalogController } from './CatalogController';

const logger = {
  info: jest.fn(),
  error: jest.fn(),
} as unknown as winston.Logger;

const fetcher = new FetcherMock('/dev/null');
const controller = new CatalogController(logger, fetcher);

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const app = express();
  app.use(controller.router);

  await new Promise<void>((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', (error?: Error) => error ? reject(error) : resolve());
  });

  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

const mockTmdb = (responses: Record<string, unknown>): jest.SpyInstance => {
  return jest.spyOn(fetcher, 'json').mockImplementation(async (_ctx, url) => {
    if (!(url.pathname in responses)) {
      throw new Error(`Unexpected TMDB request: ${url.href}`);
    }

    return responses[url.pathname];
  });
};

interface CatalogResponseBody {
  metas: Record<string, unknown>[];
}

const getJson = async (path: string): Promise<{ status: number; headers: Headers; body: CatalogResponseBody }> => {
  const response = await fetch(baseUrl + path);

  return { status: response.status, headers: response.headers, body: await response.json() as CatalogResponseBody };
};

const movieList = {
  '/3/trending/movie/week': {
    results: [
      {
        id: 700101,
        title: 'Dune: Part Two',
        release_date: '2024-02-27',
        poster_path: '/dune.jpg',
        backdrop_path: '/dune-bg.jpg',
        overview: 'Paul Atreides unites with the Fremen.',
        vote_average: 8.418,
        genre_ids: [28, 12, 878],
      },
      // has no IMDb ID and must be dropped
      { id: 700102, title: 'Untraceable Title', release_date: '1999-01-01', poster_path: '/none.jpg' },
    ],
  },
  '/3/movie/700101/external_ids': { imdb_id: 'tt15239678' },
  '/3/movie/700102/external_ids': { imdb_id: '' },
};

describe('catalog handler', () => {
  test('returns a movie catalog page as Stremio metas', async () => {
    const json = mockTmdb(movieList);

    const { status, headers, body } = await getJson('/catalog/movie/nodebrid-trending-movies.json?skip=20');

    expect(status).toBe(200);
    expect(headers.get('content-type')).toContain('application/json');
    expect(headers.get('cache-control')).toBe('public, max-age=3600');
    expect(body).toEqual({
      metas: [{
        id: 'tt15239678',
        type: 'movie',
        name: 'Dune: Part Two',
        poster: 'https://image.tmdb.org/t/p/w500/dune.jpg',
        posterShape: 'regular',
        background: 'https://image.tmdb.org/t/p/w780/dune-bg.jpg',
        description: 'Paul Atreides unites with the Fremen.',
        releaseInfo: '2024',
        imdbRating: '8.4',
        genres: ['Action', 'Adventure', 'Science Fiction'],
      }],
    });

    const listCall = json.mock.calls.find(([, url]: [unknown, URL]) => url.pathname === '/3/trending/movie/week');
    expect(listCall).toBeDefined();
    expect((listCall?.[1] as URL).searchParams.get('page')).toBe('2');
  });

  test('returns a series catalog page as Stremio metas', async () => {
    const json = mockTmdb({
      '/3/tv/popular': {
        results: [{
          id: 700201,
          name: 'Severance',
          first_air_date: '2022-02-18',
          poster_path: '/severance.jpg',
          vote_average: 8.4,
          genre_ids: [18, 9648],
        }],
      },
      '/3/tv/700201/external_ids': { imdb_id: 'tt11280740' },
    });

    const { status, body } = await getJson('/catalog/series/nodebrid-popular-series.json');

    expect(status).toBe(200);
    expect(body.metas).toEqual([{
      id: 'tt11280740',
      type: 'series',
      name: 'Severance',
      poster: 'https://image.tmdb.org/t/p/w500/severance.jpg',
      posterShape: 'regular',
      releaseInfo: '2022',
      imdbRating: '8.4',
      genres: ['Drama', 'Mystery'],
    }]);

    const listCall = json.mock.calls.find(([, url]: [unknown, URL]) => url.pathname === '/3/tv/popular');
    expect((listCall?.[1] as URL).searchParams.get('page')).toBe('1');
  });

  test('searches movies through the extra path segment', async () => {
    const json = mockTmdb({
      '/3/search/movie': {
        results: [{
          id: 700301,
          title: 'Dune',
          release_date: '2021-09-15',
          poster_path: '/dune-2021.jpg',
          vote_average: 7.8,
        }],
      },
      '/3/movie/700301/external_ids': { imdb_id: 'tt1160419' },
    });

    const { status, body } = await getJson('/catalog/movie/nodebrid-search-movies/search=dune&skip=40.json');

    expect(status).toBe(200);
    expect(body.metas).toEqual([{
      id: 'tt1160419',
      type: 'movie',
      name: 'Dune',
      poster: 'https://image.tmdb.org/t/p/w500/dune-2021.jpg',
      posterShape: 'regular',
      releaseInfo: '2021',
      imdbRating: '7.8',
    }]);

    const searchCall = json.mock.calls.find(([, url]: [unknown, URL]) => url.pathname === '/3/search/movie');
    expect((searchCall?.[1] as URL).searchParams.get('query')).toBe('dune');
    expect((searchCall?.[1] as URL).searchParams.get('page')).toBe('3');
  });

  test('searches series through the query string', async () => {
    const json = mockTmdb({
      '/3/search/tv': {
        results: [{ id: 700401, name: 'Severance', first_air_date: '2022-02-18' }],
      },
      '/3/tv/700401/external_ids': { imdb_id: 'tt11280740' },
    });

    const { status, body } = await getJson('/catalog/series/nodebrid-search-series.json?search=severance');

    expect(status).toBe(200);
    expect(body.metas).toEqual([{
      id: 'tt11280740',
      type: 'series',
      name: 'Severance',
      releaseInfo: '2022',
    }]);

    expect((json.mock.calls[0]?.[1] as URL).pathname).toBe('/3/search/tv');
  });

  test('returns empty metas without querying TMDB for a blank search', async () => {
    const json = mockTmdb({});

    const { status, body } = await getJson('/catalog/movie/nodebrid-search-movies.json');

    expect(status).toBe(200);
    expect(body).toEqual({ metas: [] });
    expect(json).not.toHaveBeenCalled();
  });

  test('degrades to empty metas when TMDB fails', async () => {
    jest.spyOn(fetcher, 'json').mockRejectedValue(new Error('TMDB is down'));

    const { status, body } = await getJson('/catalog/movie/nodebrid-top-rated-movies.json');

    expect(status).toBe(502);
    expect(body).toEqual({ metas: [] });
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('failed'), expect.anything());
  });

  test('returns empty metas for an unknown catalog', async () => {
    const json = mockTmdb({});

    const { status, body } = await getJson('/catalog/movie/does-not-exist.json');

    expect(status).toBe(404);
    expect(body).toEqual({ metas: [] });
    expect(json).not.toHaveBeenCalled();
  });
});

describe('catalog handler without a TMDB token', () => {
  const token = process.env['TMDB_ACCESS_TOKEN'];

  beforeEach(() => {
    delete process.env['TMDB_ACCESS_TOKEN'];
  });

  afterEach(() => {
    process.env['TMDB_ACCESS_TOKEN'] = token;
  });

  const mockCinemeta = (metas: Record<string, unknown>[]): jest.SpyInstance => {
    return jest.spyOn(fetcher, 'json').mockResolvedValue({ metas });
  };

  test('serves a public Cinemeta catalog page with IMDb metas', async () => {
    const json = mockCinemeta([
      { id: 'tt0111161', name: 'The Shawshank Redemption', releaseInfo: '1994', poster: 'https://images.metahub.space/poster/medium/tt0111161/img' },
      { id: 'tt0000000' },
    ]);

    const { status, headers, body } = await getJson('/catalog/movie/nodebrid-trending-movies.json?skip=20');

    expect(status).toBe(200);
    expect(headers.get('content-type')).toContain('application/json');
    expect(headers.get('cache-control')).toBe('public, max-age=3600');
    expect(body).toEqual({
      metas: [{
        id: 'tt0111161',
        type: 'movie',
        name: 'The Shawshank Redemption',
        poster: 'https://images.metahub.space/poster/medium/tt0111161/img',
        posterShape: 'regular',
        releaseInfo: '1994',
      }],
    });

    const url = json.mock.calls[0]?.[1] as URL;
    expect(url.host).toBe('v3-cinemeta.strem.io');
    expect(url.pathname).toBe('/catalog/movie/year/skip=20.json');
  });

  test('searches through Cinemeta when no token is set', async () => {
    const json = mockCinemeta([{ id: 'tt0111161', name: 'The Shawshank Redemption' }]);

    const { status, body } = await getJson('/catalog/movie/nodebrid-search-movies/search=shawshank.json');

    expect(status).toBe(200);
    // parsed response objects come from another realm, so toEqual (not toStrictEqual) compares them
    expect(body.metas).toEqual([{ id: 'tt0111161', type: 'movie', name: 'The Shawshank Redemption' }]);

    const url = json.mock.calls[0]?.[1] as URL;
    expect(url.pathname).toBe('/catalog/movie/top/search=shawshank.json');
  });

  test('degrades to empty metas when Cinemeta fails', async () => {
    jest.spyOn(fetcher, 'json').mockRejectedValue(new Error('Cinemeta is down'));

    const { status, body } = await getJson('/catalog/series/nodebrid-top-rated-series.json');

    expect(status).toBe(502);
    expect(body).toEqual({ metas: [] });
  });
});
