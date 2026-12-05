import { createTestContext } from '../test';
import { FetcherMock, ImdbId, TmdbId } from '../utils';
import { VaPlayer } from './VaPlayer';

const ctx = createTestContext();

describe('VaPlayer', () => {
  let fetcher: FetcherMock;
  let source: VaPlayer;

  beforeEach(() => {
    fetcher = new FetcherMock('/dev/null');
    source = new VaPlayer(fetcher);
  });

  test('returns empty when imdb id not found', async () => {
    jest.spyOn(fetcher, 'json').mockResolvedValue({});

    const streams = await source.handle(ctx, 'movie', new TmdbId(999999, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });

  test('returns empty when api returns error', async () => {
    jest.spyOn(fetcher, 'json')
      .mockResolvedValueOnce({ id: 'tt0133093' })
      .mockResolvedValueOnce({ status_code: '404', error: 'Not found' });

    const streams = await source.handle(ctx, 'movie', new TmdbId(550, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });

  test('returns empty when no stream urls', async () => {
    jest.spyOn(fetcher, 'json')
      .mockResolvedValueOnce({ id: 'tt0133093' })
      .mockResolvedValueOnce({ status_code: '200', data: {} });

    const streams = await source.handle(ctx, 'movie', new TmdbId(550, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });

  test('handles non-tmdb id', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt0133093', undefined, undefined));
    expect(streams).toStrictEqual([]);
  });
});
