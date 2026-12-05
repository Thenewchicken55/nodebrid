import { Context, CountryCode } from '../types';
import { Fetcher } from '../utils';
import { SourceResult } from './Source';

// only titles and headings count: player pages often ship error strings in their scripts
const ERROR_CONTENT_PATTERN = /<title>\s*(?:404|not found|error|just a moment|attention required|media not found)\b|<h[12][^>]*>\s*(?:404|not found|error|media not found|video not found)\b/i;

export const verifyEmbedUrl = async (ctx: Context, fetcher: Fetcher, url: URL): Promise<boolean> => {
  try {
    const html = await fetcher.text(ctx, url, { timeout: 8000, queueLimit: 1 });

    return html.trim().length > 0 && !ERROR_CONTENT_PATTERN.test(html);
  } catch {
    return false;
  }
};

export const verifiedEmbedResult = async (ctx: Context, fetcher: Fetcher, url: URL): Promise<SourceResult[]> => {
  if (!await verifyEmbedUrl(ctx, fetcher, url)) {
    return [];
  }

  return [{ url, meta: { countryCodes: [CountryCode.multi] } }];
};
