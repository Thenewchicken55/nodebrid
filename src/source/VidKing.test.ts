import { createTestContext } from '../test';
import { TmdbId } from '../utils';
import { VidKing } from './VidKing';

const ctx = createTestContext();

describe('VidKing', () => {
  let source: VidKing;

  beforeEach(() => {
    source = new VidKing();
  });

  test('handle tmdb black mirror s4e2', async () => {
    const streams = await source.handle(ctx, 'series', new TmdbId(42009, 4, 2));
    expect(streams).toMatchSnapshot();
  });

  test('handle tmdb full metal jacket', async () => {
    const streams = await source.handle(ctx, 'movie', new TmdbId(887, undefined, undefined));
    expect(streams).toMatchSnapshot();
  });
});
