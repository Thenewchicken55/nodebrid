import { Context, CountryCode } from '../types';
import { Fetcher } from '../utils';
import { SourceResult } from './Source';

const ERROR_BODY_PATTERN = /<title>\s*(?:404|not found|error|just a moment|attention required)\b|\b(?:video|media|movie|episode|page)\s+not\s+found\b/i;

export const verifyEmbedUrl = async (ctx: Context, fetcher: Fetcher, url: URL): Promise<boolean> => {
  try {
    const html = await fetcher.text(ctx, url, { timeout: 5000, queueLimit: 1 });

    return html.trim().length > 0 && !ERROR_BODY_PATTERN.test(html);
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
