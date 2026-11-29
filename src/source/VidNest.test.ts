import { createTestContext } from '../test';
import { ImdbId, TmdbId } from '../utils';
import { VidNest } from './VidNest';

const ctx = createTestContext();

describe('VidNest', () => {
  let source: VidNest;

  beforeEach(() => {
    source = new VidNest();
  });

  test('handle tmdb black mirror s4e2', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(42009, 4, 2));
    expect(streams).toMatchSnapshot();
  });

  test('handle imdb full metal jacket', async () => {
    const streams = await source.handle(ctx, 'movie', new ImdbId('tt0093058', undefined, undefined));
    expect(streams).toMatchSnapshot();
  });
});
