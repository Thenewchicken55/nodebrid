import { createTestContext } from '../test';
import { TmdbId } from '../utils';
import { VidLink } from './VidLink';

const ctx = createTestContext();

describe('VidLink', () => {
  let source: VidLink;

  beforeEach(() => {
    source = new VidLink();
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
