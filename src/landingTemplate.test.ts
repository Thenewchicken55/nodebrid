import { buildInstallUrl, landingTemplate } from './landingTemplate';
import { Config, CustomManifest } from './types';

const manifest = {
  id: 'org.nodebrid.addon',
  version: '1.0.0',
  name: 'NoDebrid',
  description: 'Streams movies and series directly from public streaming websites.',
  resources: ['catalog', 'stream'],
  types: ['movie', 'series'],
  catalogs: [
    { type: 'movie', id: 'nodebrid-trending-movies', name: 'Trending Movies' },
    { type: 'series', id: 'nodebrid-search-series', name: 'Search Series' },
  ],
  idPrefixes: ['tmdb:', 'tt'],
  config: [],
} as unknown as CustomManifest;

describe('buildInstallUrl', () => {
  test('builds a stremio:// deep link for a local HTTP install', () => {
    const config = { multi: 'on' } as unknown as Config;
    const url = buildInstallUrl('http://127.0.0.1:51556/', config);

    expect(url).toBe(`stremio://127.0.0.1:51556/${encodeURIComponent(JSON.stringify(config))}/manifest.json`);
  });

  test('builds a stremio:// deep link for HTTPS deployments', () => {
    expect(buildInstallUrl('https://addon.example.com')).toBe('stremio://addon.example.com/manifest.json');
    expect(buildInstallUrl('https://addon.example.com/base/', { multi: 'on' } as unknown as Config))
      .toBe(`stremio://addon.example.com/base/${encodeURIComponent(JSON.stringify({ multi: 'on' }))}/manifest.json`);
  });
});

describe('landingTemplate', () => {
  test('lists the advertised catalogs', () => {
    const html = landingTemplate(manifest);

    expect(html).toContain('Trending Movies');
    expect(html).toContain('Search Series');
  });

  test('shows why the Vyla pack is disabled and which providers it would use', () => {
    const html = landingTemplate(manifest, {
      vylaStatus: {
        available: false,
        reason: 'VYLA_TMDB_API_KEY is not set',
        providers: ['vidlink', 'vidzee'],
      },
    });

    expect(html).toContain('Vyla provider pack:');
    expect(html).toContain('disabled — VYLA_TMDB_API_KEY is not set');
    expect(html).toContain('Configured providers: vidlink, vidzee');
  });

  test('shows the enabled Vyla providers', () => {
    const html = landingTemplate(manifest, { vylaStatus: { available: true, providers: ['Vyla Vidlink'] } });

    expect(html).toContain('enabled — Vyla Vidlink');
    expect(html).toContain('Every provider has its own toggle');
  });

  test('installs through the stremio:// deep link for an HTTP server', () => {
    const html = landingTemplate(manifest, { installBase: 'http://127.0.0.1:51556' });

    expect(html).toContain('const installBase = "http://127.0.0.1:51556";');
    // the script turns the manifest URL into a stremio:// link the desktop client handles
    expect(html).toContain('stremio://');
    expect(html).toContain('manifestUrl.replace');
    // manual install instructions point at the desktop client's Addons tab
    expect(html).toContain('Addons &rarr; Add Addons');
    // the manifest URL to paste into Stremio is always shown next to the button
    expect(html).toContain('id="addonUrl"');
    expect(html).toContain('id="copyAddonUrl"');
    expect(html).toContain('id="installLink"');
  });

  test('uses the stremio:// deep link for an HTTPS deployment', () => {
    const html = landingTemplate(manifest, { installBase: 'https://addon.example.com/' });

    expect(html).toContain('const installBase = "https://addon.example.com";');
    expect(html).toContain('stremio://');
    expect(buildInstallUrl('https://addon.example.com')).toBe('stremio://addon.example.com/manifest.json');
  });

  test('falls back to the page origin when the install base is unknown', () => {
    const html = landingTemplate(manifest);

    expect(html).toContain('const installBase = window.location.origin;');
  });

  test('keeps upstream project names out of the page', () => {
    const html = landingTemplate(manifest).toLowerCase();
    // assembled here so the guard itself does not leave the names in the source tree
    const upstreamNames = ['web' + 'streamr', 'elf' + 'hosted', 'tor' + 'box', 'addons' + '.net'];

    upstreamNames.forEach(name => expect(html).not.toContain(name));
  });
});
