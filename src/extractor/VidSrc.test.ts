import winston from 'winston';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { ExtractorRegistry } from './ExtractorRegistry';
import { VidSrc } from './VidSrc';

const logger = winston.createLogger({ transports: [new winston.transports.Console({ level: 'nope' })] });
const extractorRegistry = new ExtractorRegistry(logger, [new VidSrc(new FetcherMock(`${__dirname}/__fixtures__/VidSrc`), ['vidsrc-embed.ru'])]);

const ctx = createTestContext();

describe('VidSrc', () => {
  test('Full Metal Jacket', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidsrc-embed.ru/embed/movie/tt0093058'))).toMatchSnapshot();
  });

  test('Black Mirror', async () => {
    expect(await extractorRegistry.handle(ctx, new URL('https://vidsrc-embed.ru/embed/tv/tt2085059/4-2'))).toMatchSnapshot();
  });

  test('returns no streams for the token gated player', async () => {
    const fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'text').mockResolvedValue('<html><body><iframe id="player_iframe" data-api="/vs_src.php?type=movie&amp;id=tt0111161"></iframe></body></html>');

    const vidSrc = new VidSrc(fetcher, ['vidsrc.sh']);

    expect(await vidSrc.extract(ctx, new URL('https://vidsrc.sh/embed/movie/tt0111161'), {})).toStrictEqual([]);
  });
});
