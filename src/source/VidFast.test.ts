import { createTestContext } from '../test';
import { ImdbId, TmdbId } from '../utils';
import { VidFast } from './VidFast';

const ctx = createTestContext();

describe('VidFast', () => {
  let source: VidFast;

  beforeEach(() => {
    source = new VidFast();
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
