import { DoodStream } from '../extractor/DoodStream';
import { ExternalUrl } from '../extractor/ExternalUrl';
import { SuperVideo } from '../extractor/SuperVideo';
import { createSources } from '../source';
import { MeineCloud } from '../source/MeineCloud';
import { StreamKiste } from '../source/StreamKiste';
import { VerHdLink } from '../source/VerHdLink';
import { VixSrc } from '../source/VixSrc';
import { Vyla, VylaClient } from '../source/Vyla';
import { CATALOGS } from './catalog';
import { FetcherMock } from './FetcherMock';
import { buildManifest } from './manifest';

const fetcher = new FetcherMock('/dev/null');

describe('buildManifest', () => {
  test('default manifest', async () => {
    const manifest = buildManifest(createSources(fetcher), [], {});

    expect(manifest).toMatchSnapshot({
      version: expect.any(String),
    });
  });

  test('has unchecked source without a config', () => {
    const sources = [
      new VixSrc(fetcher),
      new VerHdLink(fetcher),
      new StreamKiste(fetcher),
      new MeineCloud(fetcher),
    ];

    const manifest = buildManifest(sources, [], {});

    expect(manifest.config).toMatchSnapshot();
  });

  test('has checked source with appropriate config', () => {
    const sources = [
      new VerHdLink(fetcher),
      new StreamKiste(fetcher),
      new MeineCloud(fetcher),
    ];
    const manifest = buildManifest(sources, [], { de: 'on', includeExternalUrls: 'on' });

    expect(manifest.config).toMatchSnapshot();
  });

  test('showErrors and includeExternalUrls are unchecked by default', () => {
    const manifest = buildManifest([], [], {});

    expect(manifest.config).toMatchSnapshot();
  });

  test('has checked showErrors', () => {
    const manifest = buildManifest([], [], { showErrors: 'on' });

    expect(manifest.config).toMatchSnapshot();
  });

  test('has checked includeExternalUrls', () => {
    const manifest = buildManifest([], [], { includeExternalUrls: 'on' });

    expect(manifest.config).toMatchSnapshot();
  });

  test('disable extractors', () => {
    const extractors = [
      new DoodStream(fetcher),
      new SuperVideo(fetcher),
      new ExternalUrl(fetcher),
    ];
    const manifest = buildManifest([], extractors, { disableExtractor_doodstream: 'on' });

    expect(manifest.config).toMatchSnapshot();
  });

  test('exposes catalogs with search and skip extras', () => {
    const manifest = buildManifest([], [], {});

    expect(manifest.resources).toContain('catalog');
    expect(manifest.resources).toContain('stream');
    expect(manifest.catalogs).toHaveLength(CATALOGS.length);
    expect(manifest.catalogs?.find(catalog => catalog.id === 'nodebrid-trending-movies')).toStrictEqual({
      type: 'movie',
      id: 'nodebrid-trending-movies',
      name: 'Trending Movies',
      extra: [{ name: 'skip' }],
    });
    expect(manifest.catalogs?.find(catalog => catalog.id === 'nodebrid-search-series')).toStrictEqual({
      type: 'series',
      id: 'nodebrid-search-series',
      name: 'Search Series',
      extra: [{ name: 'search', isRequired: true }, { name: 'skip' }],
    });
  });

  test('adds a toggle for every Vyla provider', () => {
    const vylaClient = { getSources: () => [], getStream: async () => null } as unknown as VylaClient;
    const vylaSources = [
      new Vyla(fetcher, vylaClient, { key: 'vidlink', label: 'Vidlink' }),
      new Vyla(fetcher, vylaClient, { key: 'vidzee', label: 'VidZee' }),
    ];

    const manifest = buildManifest(vylaSources, [], {});

    expect(manifest.config).toContainEqual({
      key: 'disableSource_vyla-vidlink',
      type: 'checkbox',
      title: 'Disable source Vyla Vidlink',
    });
    expect(manifest.config).toContainEqual({
      key: 'disableSource_vyla-vidzee',
      type: 'checkbox',
      title: 'Disable source Vyla VidZee',
    });
  });

  test('checks the Vyla provider toggle that is disabled in the config', () => {
    const vylaClient = { getSources: () => [], getStream: async () => null } as unknown as VylaClient;
    const vylaSource = new Vyla(fetcher, vylaClient, { key: 'vidlink', label: 'Vidlink' });

    const manifest = buildManifest([vylaSource], [], { 'disableSource_vyla-vidlink': 'on' });

    expect(manifest.config).toContainEqual({
      key: 'disableSource_vyla-vidlink',
      type: 'checkbox',
      title: 'Disable source Vyla Vidlink',
      default: 'checked',
    });
  });

  test('has checked excludeResolution_2160p', () => {
    const manifest = buildManifest([], [], { excludeResolution_2160p: 'on' });

    expect(manifest.config).toMatchSnapshot();
  });
});
