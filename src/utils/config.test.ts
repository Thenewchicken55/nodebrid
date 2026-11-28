import { disableSourceConfigKey, getDefaultConfig, isSourceDisabled, parseConfigParam } from './config';

describe('getDefaultConfig', () => {
  test('has English enabled', () => {
    expect(getDefaultConfig().en).toBe('on');
  });
});

describe('parseConfigParam', () => {
  test('returns the default config when the segment is missing', () => {
    expect(parseConfigParam(undefined)).toEqual(getDefaultConfig());
    expect(parseConfigParam('')).toEqual(getDefaultConfig());
  });

  test('parses a plain JSON config', () => {
    expect(parseConfigParam('{"multi":"on","en":"on"}')).toEqual({ multi: 'on', en: 'on' });
  });

  test('parses a still-percent-encoded config', () => {
    const encoded = encodeURIComponent('{"multi":"on","hi":"on"}');

    expect(parseConfigParam(encoded)).toEqual({ multi: 'on', hi: 'on' });
  });

  test('falls back to the default config on garbage', () => {
    expect(parseConfigParam('not-json')).toEqual(getDefaultConfig());
    expect(parseConfigParam('%E0%A4%A')).toEqual(getDefaultConfig());
  });
});

describe('source toggles', () => {
  test('derives the config key from the source id', () => {
    expect(disableSourceConfigKey('vyla-vidlink')).toBe('disableSource_vyla-vidlink');
  });

  test('reports a source as disabled only when its key is in the config', () => {
    expect(isSourceDisabled({}, 'vyla-vidlink')).toBe(false);
    expect(isSourceDisabled({ 'disableSource_vyla-vidlink': 'on' }, 'vyla-vidlink')).toBe(true);
    expect(isSourceDisabled({ 'disableSource_vyla-vidzee': 'on' }, 'vyla-vidlink')).toBe(false);
  });
});
