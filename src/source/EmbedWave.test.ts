import { createTestContext } from '../test';
import { FetcherMock, ImdbId, TmdbId } from '../utils';
import { EmbedWave } from './EmbedWave';

const ctx = createTestContext();

describe('EmbedWave', () => {
  let fetcher: FetcherMock;
  let source: EmbedWave;

  beforeEach(() => {
    fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'text').mockResolvedValue('<html><body>ok</body></html>');
    source = new EmbedWave(fetcher);
  });

  test('handle tmdb black mirror s4e2', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(42009, 4, 2));
    expect(streams).toStrictEqual([
      { url: new URL('https://embedwave.cc/embed/tv/42009/4/2'), meta: { countryCodes: ['multi'] } },
    ]);
  });

  test('handle imdb full metal jacket', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt0093058', undefined, undefined));
    expect(streams).toStrictEqual([
      { url: new URL('https://embedwave.cc/embed/movie/tt0093058'), meta: { countryCodes: ['multi'] } },
    ]);
  });

  test('returns empty when verification fails', async () => {
    jest.spyOn(fetcher, 'text').mockRejectedValue(new Error('Not found'));
    const streams = await source.handle(ctx, 'movie', new TmdbId(999999, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });
});
