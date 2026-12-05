import { createTestContext } from '../test';
import { FetcherMock, TmdbId } from '../utils';
import { NetMirror } from './NetMirror';

const ctx = createTestContext();

describe('NetMirror', () => {
  let fetcher: FetcherMock;
  let source: NetMirror;

  beforeEach(() => {
    fetcher = new FetcherMock('/dev/null');
    source = new NetMirror(fetcher);
  });

  test('returns empty when ok is false', async () => {
    jest.spyOn(fetcher, 'json')
      .mockResolvedValueOnce({ id: 'tt0133093' })
      .mockResolvedValueOnce({ ok: false });

    const streams = await source.handle(ctx, 'movie', new TmdbId(550, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });

  test('returns empty on error', async () => {
    jest.spyOn(fetcher, 'json').mockRejectedValue(new Error('Network error'));

    const streams = await source.handle(ctx, 'movie', new TmdbId(550, undefined, undefined));
    expect(streams).toStrictEqual([]);
  });
});
