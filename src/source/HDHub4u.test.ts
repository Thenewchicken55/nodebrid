import rot13Cipher from 'rot13-cipher';
import { NotFoundError } from '../error';
import { createTestContext } from '../test';
import { FetcherMock, ImdbId } from '../utils';
import { HDHub4u } from './HDHub4u';

const ctx = createTestContext();

describe('HDHub4u', () => {
  let source: HDHub4u;

  beforeEach(() => {
    source = new HDHub4u(new FetcherMock(`${__dirname}/__fixtures__/HDHub4u`));
  });

  test('handle superman 2025', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt5950044', undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle the bone temple 2026', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt32141377', undefined, undefined));
    expect(streams).toMatchSnapshot();
  });

  test('handle stranger things s05e01', async () => {
    const streams = await source.handle(ctx, 'series', new ImdbId('tt4574334', 5, 1));
    expect(streams).toMatchSnapshot();
  });

  test('handle stranger things s05e08', async () => {
    const streams = await source.handle(ctx, 'series', new ImdbId('tt4574334', 5, 8));
    expect(streams).toMatchSnapshot();
  });

  test('follows redirected quality links and resolves their hub page', async () => {
    const fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'json').mockResolvedValue({
      hits: [{ document: { imdb_id: 'tt9900112', permalink: '/redirected-test/', post_title: 'Redirected Test' } }],
    });
    jest.spyOn(fetcher, 'getFinalRedirectUrl').mockResolvedValue(new URL('https://hdhub4u.test/'));

    const redirectData = btoa(btoa(rot13Cipher(btoa(JSON.stringify({ o: btoa('https://hblinks.lol/archives/9900112') })))));
    jest.spyOn(fetcher, 'text')
      .mockResolvedValueOnce('<html><a href="https://redirect.test/?id=nav">HDHub4u</a><a href="https://redirect.test/?id=one">1080p Links [2.5GB]</a></html>')
      .mockResolvedValueOnce(`<script>s('o','${redirectData}')</script>`)
      .mockResolvedValueOnce('<html><a href="https://hubdrive.blog/file/9900112">HubDrive</a></html>');

    const redirectedSource = new HDHub4u(fetcher);
    const streams = await redirectedSource.handle(ctx, 'movie', new ImdbId('tt9900112', undefined, undefined));

    expect(streams).toStrictEqual([
      { url: new URL('https://hubdrive.blog/file/9900112'), meta: { countryCodes: ['multi'], referer: 'https://hblinks.lol/archives/9900112' } },
    ]);
  });

  test('keeps the working mirrors when another mirror link is dead', async () => {
    const fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'json').mockResolvedValue({
      hits: [{ document: { imdb_id: 'tt9900113', permalink: '/redirected-dead-mirror/', post_title: 'Redirected Dead Mirror' } }],
    });
    jest.spyOn(fetcher, 'getFinalRedirectUrl').mockResolvedValue(new URL('https://hdhub4u.test/'));

    const redirectData = btoa(btoa(rot13Cipher(btoa(JSON.stringify({ o: btoa('https://hblinks.lol/archives/9900113') })))));
    jest.spyOn(fetcher, 'text')
      .mockResolvedValueOnce('<html><a href="https://redirect.test/?id=dead">1080p Links [2.5GB]</a><a href="https://redirect.test/?id=alive">720p Links [1.3GB]</a></html>')
      .mockRejectedValueOnce(new NotFoundError())
      .mockResolvedValueOnce(`<script>s('o','${redirectData}')</script>`)
      .mockResolvedValueOnce('<html><a href="https://hubdrive.blog/file/9900113">HubDrive</a></html>');

    const partialSource = new HDHub4u(fetcher);

    expect(await partialSource.handle(ctx, 'movie', new ImdbId('tt9900113', undefined, undefined))).toStrictEqual([
      { url: new URL('https://hubdrive.blog/file/9900113'), meta: { countryCodes: ['multi'], referer: 'https://hblinks.lol/archives/9900113' } },
    ]);
  });

  test('returns nothing when the search index has no hits', async () => {
    const fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'json').mockResolvedValue({ hits: [] });

    const emptySource = new HDHub4u(fetcher);

    expect(await emptySource.handle(ctx, 'movie', new ImdbId('tt0000001', undefined, undefined))).toStrictEqual([]);
  });
});
