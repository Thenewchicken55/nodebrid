import { createHash } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import { CacheableMemory } from 'cacheable';
import { Subtitle } from 'stremio-addon-sdk';
import { Context, CountryCode, SubtitleTrack } from '../types';
import { Fetcher } from './Fetcher';
import { getImdbId, getTmdbId, Id, ImdbId } from './id';
import { iso639FromCountryCode, languageFromCountryCode } from './language';
import { checkSubtitle } from './MediaProbe';

export interface SubtitleClient {
  getSubtitles(ctx: Context, id: Id, signal: AbortSignal): Promise<SubtitleTrack[]>;
}

const fetchTracks = async (url: string, signal: AbortSignal): Promise<SubtitleTrack[]> => {
  try {
    const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]) });
    if (!response.ok) {
      await response.body?.cancel();
      return [];
    }

    const data = await response.json() as { subtitles?: { url: string; lang: string }[] } | SubtitleTrack[];
    if (Array.isArray(data)) {
      return data;
    }
    return (data.subtitles ?? []).map(({ url, lang }) => ({ url, language: lang }));
  } catch {
    return [];
  }
};

const lookupTracks = async (id: Id, signal: AbortSignal): Promise<SubtitleTrack[]> => {
  const isEpisode = id.season !== undefined && id.episode !== undefined;
  const path = isEpisode ? `tv/${id.id}/${id.season}/${id.episode}` : `movie/${id.id}`;
  const requests = ['v1', 'v2'].map(version => fetchTracks(`https://sub.vdrk.site/${version}/${path}`, signal));
  if (id instanceof ImdbId) {
    const name = isEpisode ? `series/${id.id}:${id.season}:${id.episode}` : `movie/${id.id}`;
    requests.push(fetchTracks(`https://opensubtitles-v3.strem.io/subtitles/${name}.json`, signal));

    // For anime, also try absolute episode numbering and alternative formats
    if (isEpisode) {
      const absoluteEpisode = (id.season - 1) * 20 + id.episode; // Rough estimate for absolute numbering
      const alternativePaths = [
        `series/${id.id}:${absoluteEpisode}`,
        `series/${id.id}:S${String(id.season).padStart(2, '0')}E${String(id.episode).padStart(2, '0')}`,
        `series/${id.id}:${id.episode}`, // Absolute episode only
      ];
      for (const altPath of alternativePaths) {
        requests.push(fetchTracks(`https://opensubtitles-v3.strem.io/subtitles/${altPath}.json`, signal));
      }
    }
  }

  return (await Promise.all(requests)).flat();
};

export const createSubtitleClient = (fetcher: Fetcher): SubtitleClient => ({
  async getSubtitles(ctx, id, signal) {
    const matching = id instanceof ImdbId ? getTmdbId(ctx, fetcher, id) : getImdbId(ctx, fetcher, id);
    const mapped = Promise.race([matching.catch(() => undefined), setTimeout(1500, undefined, { ref: false })])
      .then(other => other && (!(other instanceof ImdbId) || /^tt\d+$/.test(other.id))
        ? lookupTracks(other, signal)
        : []);
    const [original, additional] = await Promise.all([lookupTracks(id, signal), mapped]);
    return [...original, ...additional];
  },
});

const languages = new Map<string, string>([
  ['bengali', 'ben'], ['bn', 'ben'], ['brazilian', 'por'], ['brazilian portuguese', 'por'], ['da', 'dan'], ['danish', 'dan'],
  ['farsi', 'fas'], ['fi', 'fin'], ['finnish', 'fin'], ['spanish', 'spa'], ['sv', 'swe'], ['swedish', 'swe'],
]);
for (const code of Object.values(CountryCode).filter(code => code !== CountryCode.multi && code !== CountryCode.bl)) {
  const language = iso639FromCountryCode(code) as string;
  languages.set(code, language);
  languages.set(languageFromCountryCode(code).toLowerCase(), language);
}

const toLanguage = (label: string): string => {
  const decoration = /(?:\d+|[\s_-]+(?:hearing[\s-]+impaired|forced|sdh|cc|hi))$/i;
  let base = label.replace(/\s*[[(].*$/, '').trim();
  while (decoration.test(base)) {
    base = base.replace(decoration, '').trimEnd();
  }
  const key = base.toLowerCase();
  const tonedDown = key.split(/[-_]/)[0] as string;
  return languages.get(key) ?? languages.get(tonedDown) ?? (/^[a-z]{3}$/.test(tonedDown) ? tonedDown : base || label);
};

const loadTracks = async (work: () => Promise<SubtitleTrack[]>, signal: AbortSignal): Promise<SubtitleTrack[]> => {
  const timedOut = new Promise<SubtitleTrack[]>(resolve => signal.addEventListener('abort', () => resolve([]), { once: true }));
  try {
    return await Promise.race([work(), timedOut]);
  } catch {
    return [];
  }
};

const validateTracks = async (tracks: SubtitleTrack[], signal: AbortSignal): Promise<Subtitle[]> => {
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
      if (!await checkSubtitle(url, signal)) {
        return undefined;
      }
      return { id: createHash('sha256').update(url.href).digest('hex'), url: url.href, lang };
    } catch {
      return undefined;
    }
  }));

  return results.filter(subtitle => subtitle !== undefined);
};

export const getStreamSubtitles = async (tracks: SubtitleTrack[]): Promise<Subtitle[]> =>
  validateTracks(tracks, AbortSignal.timeout(2500));

const lookups = new WeakMap<SubtitleClient, CacheableMemory>();

export const getTitleSubtitles = async (client: SubtitleClient, ctx: Context, id: Id): Promise<Subtitle[]> => {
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

  const signal = AbortSignal.timeout(9000);
  const pending = loadTracks(() => client.getSubtitles(ctx, id, signal), signal)
    .then(tracks => validateTracks(tracks, signal))
    .catch(() => []);
  cache.set(key, pending, 60000);
  return pending;
};
