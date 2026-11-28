import { Extractor } from '../extractor';
import { Source } from '../source';
import { Config, CountryCode, CustomManifest } from '../types';
import { CATALOGS } from './catalog';
import {
  disableExtractorConfigKey,
  disableSourceConfigKey,
  excludeResolutionConfigKey,
  isExtractorDisabled,
  isResolutionExcluded,
  isSourceDisabled,
} from './config';
import { envGetAppId, envGetAppName } from './env';
import { flagFromCountryCode, languageFromCountryCode } from './language';
import { RESOLUTIONS } from './resolution';

const typedEntries = <T extends object>(obj: T): [keyof T, T[keyof T]][] => (Object.entries(obj) as [keyof T, T[keyof T]][]);

export const buildManifest = (sources: Source[], extractors: Extractor[], config: Config): CustomManifest => {
  const manifest: CustomManifest = {
    id: envGetAppId(),
    version: '1.0.0',
    name: envGetAppName(),
    description: 'Streams movies and series directly from public streaming websites. No Debrid service, no P2P.\nConfigure the add-on for additional languages and sources.',
    resources: [
      'catalog',
      'stream',
    ],
    types: [
      'movie',
      'series',
    ],
    catalogs: CATALOGS.map(catalog => ({
      type: catalog.type,
      id: catalog.id,
      name: catalog.name,
      extra: catalog.list === 'search'
        ? [{ name: 'search', isRequired: true }, { name: 'skip' }]
        : [{ name: 'skip' }],
    })),
    idPrefixes: ['tmdb:', 'tt'],
    logo: 'https://emojiapi.dev/api/v1/clapper_board/256.png',
    behaviorHints: {
      p2p: false,
      configurable: true,
      configurationRequired: false,
    },
    config: [],
  };

  sources.sort((sourceA, sourceB) => sourceA.label.localeCompare(sourceB.label));

  const countryCodeSources: Partial<Record<CountryCode, Source[]>> = {};
  sources.forEach(source =>
    source.countryCodes
      .forEach(countryCode => countryCodeSources[countryCode] = [...(countryCodeSources[countryCode] ?? []), source]));

  const sortedLanguageSources = typedEntries(countryCodeSources)
    .sort(([countryCodeA], [countryCodeB]) => {
      if (countryCodeB === CountryCode.multi) {
        return 1;
      }

      return countryCodeA.localeCompare(countryCodeB);
    });

  const languages: string[] = [];
  for (const [countryCode, sources] of sortedLanguageSources) {
    const language = languageFromCountryCode(countryCode);
    languages.push(language);

    manifest.config.push({
      key: countryCode,
      type: 'checkbox',
      title: `${language} ${flagFromCountryCode(countryCode)} (${(sources as Source[]).map(source => source.label).sort().join(', ')})`,
      ...(countryCode in config && { default: 'checked' }),
    });
  }

  manifest.config.push({
    key: 'showErrors',
    type: 'checkbox',
    title: 'Show errors',
    ...('showErrors' in config && { default: 'checked' }),
  });

  manifest.config.push({
    key: 'includeExternalUrls',
    type: 'checkbox',
    title: 'Include external URLs in results',
    ...('includeExternalUrls' in config && { default: 'checked' }),
  });

  manifest.config.push({
    key: 'mediaFlowProxyUrl',
    type: 'text',
    title: 'MediaFlow Proxy URL',
    default: config['mediaFlowProxyUrl'] ?? '',
  });

  manifest.config.push({
    key: 'mediaFlowProxyPassword',
    type: 'password',
    title: 'MediaFlow Proxy Password',
    default: config['mediaFlowProxyPassword'] ?? '',
  });

  RESOLUTIONS.forEach((resolution) => {
    manifest.config.push({
      key: excludeResolutionConfigKey(resolution),
      type: 'checkbox',
      title: `Exclude resolution ${resolution}`,
      ...(isResolutionExcluded(config, resolution) && { default: 'checked' }),
    });
  });

  extractors.forEach((extractor) => {
    if (extractor.id === 'external') {
      return;
    }

    manifest.config.push({
      key: disableExtractorConfigKey(extractor),
      type: 'checkbox',
      title: `Disable extractor ${extractor.label}`,
      ...(isExtractorDisabled(config, extractor) && { default: 'checked' }),
    });
  });

  // the Vyla pack is loaded asynchronously, so its providers only get their own toggle once they exist
  sources.filter(source => source.id.startsWith('vyla-')).forEach((source) => {
    manifest.config.push({
      key: disableSourceConfigKey(source.id),
      type: 'checkbox',
      title: `Disable source ${source.label}`,
      ...(isSourceDisabled(config, source.id) && { default: 'checked' }),
    });
  });

  manifest.description += `\n\nSupported languages: ${languages.filter(language => language !== 'Multi').join(', ')}`;
  manifest.description += `\n\nSupported sources: ${sources.map(source => source.label).join(', ')}`;
  manifest.description += `\n\nSupported extractors: ${extractors.map(extractor => extractor.label).join(', ')}`;

  return manifest;
};
