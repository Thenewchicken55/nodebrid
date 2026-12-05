import { CountryCode } from '../types';
import { Source, sourceResultCacheTtl } from './Source';

describe('Source', () => {
  test('stats returns something', async () => {
    const stats = Source.stats();

    expect(stats).toHaveProperty('sourceResultCache');
    expect(stats.sourceResultCache).toBeTruthy();
  });

  test('keeps empty results only briefly', async () => {
    expect(sourceResultCacheTtl([], 43200000)).toBe(15 * 60 * 1000);
  });

  test('caches results for the full ttl', async () => {
    const sourceResults = [{ url: new URL('https://example.com/file'), meta: { countryCodes: [CountryCode.multi] } }];

    expect(sourceResultCacheTtl(sourceResults, 43200000)).toBe(43200000);
  });
});
