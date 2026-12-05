import { createTestContext } from '../test';
import { CountryCode } from '../types';
import { FetcherMock } from '../utils';
import { verifiedEmbedResult, verifyEmbedUrl } from './embed-helper';

const ctx = createTestContext();

describe('embed-helper', () => {
  const url = new URL('https://example.com/embed/movie/550');

  test('verifyEmbedUrl returns true for valid html', async () => {
    const fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'text').mockResolvedValue('<html><body><iframe src="https://player.example.com"></iframe></body></html>');

    await expect(verifyEmbedUrl(ctx, fetcher, url)).resolves.toBe(true);
  });

  test('verifyEmbedUrl returns false for empty html', async () => {
    const fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'text').mockResolvedValue('   ');

    await expect(verifyEmbedUrl(ctx, fetcher, url)).resolves.toBe(false);
  });

  test('verifyEmbedUrl returns false for error page html', async () => {
    const fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'text').mockResolvedValue('<html><head><title>404 Not Found</title></head><body>Video not found</body></html>');

    await expect(verifyEmbedUrl(ctx, fetcher, url)).resolves.toBe(false);
  });

  test('verifyEmbedUrl ignores error text that only appears in player scripts', async () => {
    const fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'text').mockResolvedValue('<html><head><title>Player</title></head><body><script>msg(\'Media not found\')</script></body></html>');

    await expect(verifyEmbedUrl(ctx, fetcher, url)).resolves.toBe(true);
  });

  test('verifyEmbedUrl returns false for a not found heading', async () => {
    const fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'text').mockResolvedValue('<html><body><h1>Video not found</h1></body></html>');

    await expect(verifyEmbedUrl(ctx, fetcher, url)).resolves.toBe(false);
  });

  test('verifyEmbedUrl returns false when fetcher throws', async () => {
    const fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'text').mockRejectedValue(new Error('Network error'));

    await expect(verifyEmbedUrl(ctx, fetcher, url)).resolves.toBe(false);
  });

  test('verifiedEmbedResult returns source result when verified', async () => {
    const fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'text').mockResolvedValue('<html><body>ok</body></html>');

    await expect(verifiedEmbedResult(ctx, fetcher, url)).resolves.toStrictEqual([
      { url, meta: { countryCodes: [CountryCode.multi] } },
    ]);
  });

  test('verifiedEmbedResult returns empty array when verification fails', async () => {
    const fetcher = new FetcherMock('/dev/null');
    jest.spyOn(fetcher, 'text').mockRejectedValue(new Error('timeout'));

    await expect(verifiedEmbedResult(ctx, fetcher, url)).resolves.toStrictEqual([]);
  });
});
