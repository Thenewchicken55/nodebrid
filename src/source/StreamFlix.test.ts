import { createTestContext } from '../test';
import { FetcherMock, TmdbId } from '../utils';
import { StreamFlix } from './StreamFlix';

const ctx = createTestContext();

describe('StreamFlix', () => {
  let fetcher: FetcherMock;
  let source: StreamFlix;

  beforeEach(() => {
    fetcher = new FetcherMock('/dev/null');
    source = new StreamFlix(fetcher);
  });

  test('handle tmdb movie', async () => {
    jest.spyOn(fetcher, 'json')
      .mockResolvedValueOnce({ data: [{ tmdb: '550', moviename: 'Fight Club', movielink: '/movies/fight-club.mp4', moviekey: 'fight-club' }] })
      .mockResolvedValueOnce({ download: ['https://cdn1.example.com/', 'https://cdn2.example.com/'] });

    const streams = await source.handle(ctx, 'movie', new TmdbId(550, undefined, undefined));
    expect(streams).toHaveLength(2);
    expect(streams[0]?.url.href).toBe('https://cdn1.example.com/movies/fight-club.mp4');
    expect(streams[0]?.resolved?.label).toContain('StreamFlix');
    expect(streams[0]?.resolved?.format).toBe('mp4');
  });

  test('returns empty when no tmdb match', async () => {
    jest.spyOn(fetcher, 'json').mockResolvedValue({ data: [] });

    const streams = await source.handle(ctx, 'movie', new TmdbId(999999, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });
});
