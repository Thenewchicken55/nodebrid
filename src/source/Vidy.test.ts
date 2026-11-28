import { createTestContext } from '../test';
import { TmdbId } from '../utils';
import { Vidy } from './Vidy';

const ctx = createTestContext();

describe('Vidy', () => {
  let source: Vidy;

  beforeEach(() => {
    source = new Vidy();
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
