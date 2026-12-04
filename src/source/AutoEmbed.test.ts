import { createTestContext } from '../test';
import { FetcherMock, ImdbId, TmdbId } from '../utils';
import { AutoEmbed } from './AutoEmbed';

const ctx = createTestContext();

describe('AutoEmbed', () => {
  let fetcher: FetcherMock;
  let source: AutoEmbed;

  beforeEach(() => {
    fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'text').mockResolvedValue('<html><body>ok</body></html>');
    source = new AutoEmbed(fetcher);
  });

  test('handle tmdb black mirror s4e2', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(42009, 4, 2));
    expect(streams).toStrictEqual([
      { url: new URL('https://player.autoembed.cc/embed/tv/42009/4/2'), meta: { countryCodes: ['multi'] } },
    ]);
  });

  test('handle imdb full metal jacket', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt0093058', undefined, undefined));
    expect(streams).toStrictEqual([
      { url: new URL('https://player.autoembed.cc/embed/movie/tt0093058'), meta: { countryCodes: ['multi'] } },
    ]);
  });

  test('returns empty when verification fails', async () => {
    jest.spyOn(fetcher, 'text').mockRejectedValue(new Error('Not found'));
    const streams = await source.handle(ctx, 'movie', new TmdbId(999999, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });
});
