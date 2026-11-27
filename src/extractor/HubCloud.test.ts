import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { HubCloud } from './HubCloud';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const extractorRegistry = new ExtractorRegistry(logger, [new HubCloud(new FetcherMock(`${__dirname}/__fixtures__/HubCloud`))]);

const ctx = createTestContext();

describe('HubCloud', () => {
  test('handle dexter original sin 2024 s01e01', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://hubcloud.one/drive/idt1evqfuviqiei'))).toMatchSnapshot();
  });

  test('handle crayon shin-chan 1993', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://hubcloud.one/drive/bffzqlpqfllfcld'))).toMatchSnapshot();
  });

  test('handle dark 2017 s03e08', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://hubcloud.one/drive/nknlofk8snfnknh'))).toMatchSnapshot();
  });

  test('handle goat 2026', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://hubcloud.foo/drive/p94k4dccjwxjcx4'))).toMatchSnapshot();
  });

  test('prefers the pixel server override from the inline script', async () => {
    const fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'text').mockImplementation(async (_ctx, url) => {
      if (url.hostname === 'gamerxyt.com') {
        return '<html><head><title>Movie 2024 1080p</title></head><body><span id="size">1.5 GB</span>'
          + '<a href="https://pixeldrain.dev/u/staticid">Download [PixelServer : 2]</a>'
          + '<script>var pxl = "https://pixeldrain.dev/u/liveid";</script></body></html>';
      }

      return 'var url = \'https://gamerxyt.com/hubcloud.php?x=1\'';
    });

    const results = await new HubCloud(fetcher).extract(ctx, new URL('https://hubcloud.mov/drive/pxltest'), {});

    expect(results.map(result => result.url.href)).toStrictEqual(['https://pixeldrain.dev/api/file/liveid?download=']);
  });
});
