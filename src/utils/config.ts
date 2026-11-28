import { Extractor } from '../extractor';
import { Config } from '../types';

export const getDefaultConfig = (): Config => {
  return { multi: 'on', en: 'on' };
};

/**
 * Stremio clients carry the configuration as a URL-encoded JSON path segment. Some clients
 * normalize or re-encode that segment, so accept a still-encoded value and fall back to the
 * default config rather than failing the whole request.
 */
export const parseConfigParam = (raw: string | undefined): Config => {
  if (!raw) {
    return getDefaultConfig();
  }

  for (const candidate of [raw, safeDecode(raw)]) {
    if (!candidate) {
      continue;
    }

    try {
      return JSON.parse(candidate) as Config;
    } catch {
      // try the next candidate
    }
  }

  return getDefaultConfig();
};

const safeDecode = (value: string): string | undefined => {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
};

export const showErrors = (config: Config): boolean => 'showErrors' in config;

export const showExternalUrls = (config: Config): boolean => 'includeExternalUrls' in config;

export const hasMultiEnabled = (config: Config): boolean => 'multi' in config;

export const disableExtractorConfigKey = (extractor: Extractor): string => `disableExtractor_${extractor.id}`;

export const isExtractorDisabled = (config: Config, extractor: Extractor): boolean => disableExtractorConfigKey(extractor) in config;

export const excludeResolutionConfigKey = (resolution: string): string => `excludeResolution_${resolution}`;

export const isResolutionExcluded = (config: Config, resolution: string): boolean => excludeResolutionConfigKey(resolution) in config;

export const disableSourceConfigKey = (sourceId: string): string => `disableSource_${sourceId}`;

export const isSourceDisabled = (config: Config, sourceId: string): boolean => disableSourceConfigKey(sourceId) in config;
