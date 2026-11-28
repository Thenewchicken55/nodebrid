import { createHash } from 'node:crypto';
import { CacheableMemory } from 'cacheable';
import { Subtitle } from 'stremio-addon-sdk';
import { CountryCode } from '../types';
import { TmdbId } from '../utils/id';
import { iso639FromCountryCode, languageFromCountryCode } from '../utils/language';
import { checkVylaSubtitle } from './VylaPlayback';

export interface VylaSubtitleTrack {
  file?: string;
  url?: string;
  label?: string;
  language?: string;
  name?: string;
}

export interface VylaSubtitleClient {
  getSubtitles?(id: string, season?: number | null, episode?: number | null): Promise<VylaSubtitleTrack[]>;
}

const languages = new Map<string, string>([
  ['bengali', 'ben'], ['bn', 'ben'], ['brazilian', 'por'], ['brazilian portuguese', 'por'],
  ['farsi', 'fas'], ['fi', 'fin'], ['finnish', 'fin'], ['spanish', 'spa'], ['sv', 'swe'], ['swedish', 'swe'],
]);
for (const code of Object.values(CountryCode).filter(code => code !== CountryCode.multi && code !== CountryCode.bl)) {
  const language = iso639FromCountryCode(code) as string;
  languages.set(code, language);
  languages.set(languageFromCountryCode(code).toLowerCase(), language);
}

const toLanguage = (label: string): string => {
  const key = label.toLowerCase().replace(/(?:\s*[[(].*|\d+)$/, '').trim().replace(/\s+(?:cc|hi|sdh)$/, '');
  const tonedDown = key.split(/[-_]/)[0] as string;
  return languages.get(key) ?? languages.get(tonedDown) ?? (/^[a-z]{3}$/.test(tonedDown) ? tonedDown : label);
};

const loadTracks = async (work: () => Promise<VylaSubtitleTrack[]>, signal: AbortSignal): Promise<VylaSubtitleTrack[]> => {
  const timedOut = new Promise<VylaSubtitleTrack[]>(resolve => signal.addEventListener('abort', () => resolve([]), { once: true }));
  try {
    return await Promise.race([work(), timedOut]);
  } catch {
    return [];
  }
};

const validateTracks = async (tracks: VylaSubtitleTrack[], signal: AbortSignal): Promise<Subtitle[]> => {
  if (signal.aborted) {
    return [];
  }

  const unique = new Map<string, { url: URL; lang: string }>();
  for (const track of tracks) {
    const url = URL.parse(track.file ?? track.url ?? '');
    if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password || unique.has(url.href)) {
      continue;
    }

    const lang = toLanguage((track.language ?? track.label ?? track.name ?? '').trim() || 'und');
    unique.set(url.href, { url, lang });
  }

  const primary = new Map<string, { url: URL; lang: string }>();
  const alternates: { url: URL; lang: string }[] = [];
  for (const track of unique.values()) {
    if (primary.has(track.lang)) {
      alternates.push(track);
    } else {
      primary.set(track.lang, track);
    }
  }

  const results = await Promise.all([...primary.values(), ...alternates].slice(0, 24).map(async ({ url, lang }) => {
    try {
      if (!await checkVylaSubtitle(url, signal)) {
        return undefined;
      }
      return { id: createHash('sha256').update(url.href).digest('hex'), url: url.href, lang };
    } catch {
      return undefined;
    }
  }));

  return results.filter(subtitle => subtitle !== undefined);
};

export const getVylaStreamSubtitles = async (tracks: VylaSubtitleTrack[]): Promise<Subtitle[]> =>
  validateTracks(tracks, AbortSignal.timeout(2500));

const lookups = new WeakMap<VylaSubtitleClient, CacheableMemory>();

export const getVylaTitleSubtitles = async (client: VylaSubtitleClient, id: TmdbId): Promise<Subtitle[]> => {
  if (!client.getSubtitles) {
    return [];
  }

  let cache = lookups.get(client);
  if (!cache) {
    cache = new CacheableMemory({ lruSize: 256, useClone: false });
    lookups.set(client, cache);
  }

  const key = JSON.stringify([id.id, id.season, id.episode]);
  const cached = cache.get<Promise<Subtitle[]>>(key);
  if (cached) {
    return cached;
  }

  const { getSubtitles } = client;
  const signal = AbortSignal.timeout(2500);
  const pending = loadTracks(() => getSubtitles.call(client, `${id.id}`, id.season ?? null, id.episode ?? null), signal)
    .then(tracks => validateTracks(tracks, signal));
  cache.set(key, pending, 60000);
  return pending;
};
