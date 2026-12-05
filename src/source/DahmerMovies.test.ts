import { createTestContext } from '../test';
import { FetcherMock, TmdbId } from '../utils';
import { DahmerMovies } from './DahmerMovies';

const ctx = createTestContext();

describe('DahmerMovies', () => {
  let fetcher: FetcherMock;
  let source: DahmerMovies;

  beforeEach(() => {
    process.env['TMDB_ACCESS_TOKEN'] = 'test_key';
    fetcher = new FetcherMock('/dev/null');
    source = new DahmerMovies(fetcher);
  });

  test('handle tmdb movie', async () => {
    jest.spyOn(fetcher, 'text')
      .mockResolvedValueOnce('<tr><td><a href="video.mkv">Fight Club (1999) 1080p.mkv</a></td><td>1.5 GB</td></tr>');
    jest.spyOn(fetcher, 'json').mockResolvedValueOnce({
      title: 'Fight Club',
      release_date: '1999-10-15',
    });

    const streams = await source.handle(ctx, 'movie', new TmdbId(550, undefined, undefined));
    expect(streams).toHaveLength(1);
    expect(streams[0]?.url.href).toContain('p.111477.xyz/bulk?u=');
    expect(streams[0]?.resolved?.label).toContain('DahmerMovies');
  });
});
