import { createTestContext } from '../test';
import { SubtitleTrack } from '../types';
import { FetcherMock } from './FetcherMock';
import * as ids from './id';
import { ImdbId, TmdbId } from './id';
import { checkSubtitle } from './MediaProbe';
import { createSubtitleClient, getStreamSubtitles, getTitleSubtitles } from './Subtitles';

jest.mock('./MediaProbe');

const check = jest.mocked(checkSubtitle);
const url = (path: string): string => `https://captions.example.com/${path}`;
const ctx = createTestContext();
const fetcher = new FetcherMock('/dev/null');

beforeEach(() => {
  check.mockReset().mockResolvedValue(true);
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('combines IMDb and matching TMDB catalogs for an episode, then validates each unique URL once', async () => {
  const imdb = new ImdbId('tt13207736', 2, 3);
  const tmdb = new TmdbId(225634, 1, 3);
  const getTmdbId = jest.spyOn(ids, 'getTmdbId').mockResolvedValue(tmdb);
  const download = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    switch (String(input)) {
      case 'https://opensubtitles-v3.strem.io/subtitles/series/tt13207736:2:3.json':
      case 'https://opensubtitles-v3.strem.io/subtitles/series/tt13207736:23.json':
      case 'https://opensubtitles-v3.strem.io/subtitles/series/tt13207736:S02E03.json':
      case 'https://opensubtitles-v3.strem.io/subtitles/series/tt13207736:3.json':
        return Response.json({ subtitles: [{ url: url('shared'), lang: 'eng' }] });
      case 'https://sub.vdrk.site/v2/tv/225634/1/3':
        return Response.json([{ file: url('shared'), label: 'English' }, { file: url('tmdb-only'), label: 'Spanish' }]);
      case 'https://sub.vdrk.site/v1/tv/225634/1/3':
        return new Response('Not Found', { status: 404 });
      default:
        return Response.json([]);
    }
  });

  const result = await getTitleSubtitles(createSubtitleClient(fetcher), ctx, imdb);
  expect(result.map(track => [track.url, track.lang])).toEqual([[url('shared'), 'eng'], [url('tmdb-only'), 'spa']]);
  expect(check).toHaveBeenCalledTimes(2);
  expect(getTmdbId).toHaveBeenCalledWith(ctx, fetcher, imdb);
  expect(download.mock.calls.map(([input]) => input)).toEqual([
    'https://sub.vdrk.site/v1/tv/tt13207736/2/3',
    'https://sub.vdrk.site/v2/tv/tt13207736/2/3',
    'https://opensubtitles-v3.strem.io/subtitles/series/tt13207736:2:3.json',
    'https://opensubtitles-v3.strem.io/subtitles/series/tt13207736:23.json',
    'https://opensubtitles-v3.strem.io/subtitles/series/tt13207736:S02E03.json',
    'https://opensubtitles-v3.strem.io/subtitles/series/tt13207736:3.json',
    'https://sub.vdrk.site/v1/tv/225634/1/3',
    'https://sub.vdrk.site/v2/tv/225634/1/3',
  ]);
});

test('requests OpenSubtitles for the real external IMDb ID of a TMDB movie', async () => {
  const tmdb = new TmdbId(155, undefined, undefined);
  const imdb = new ImdbId('tt0468569', undefined, undefined);
  jest.spyOn(ids, 'getImdbId').mockResolvedValue(imdb);
  const download = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({}));

  await expect(createSubtitleClient(fetcher).getSubtitles(ctx, tmdb, new AbortController().signal)).resolves.toEqual([]);
  expect(download.mock.calls.map(([input]) => input)).toEqual([
    'https://sub.vdrk.site/v1/movie/155',
    'https://sub.vdrk.site/v2/movie/155',
    'https://sub.vdrk.site/v1/movie/tt0468569',
    'https://sub.vdrk.site/v2/movie/tt0468569',
    'https://opensubtitles-v3.strem.io/subtitles/movie/tt0468569.json',
  ]);
});

test.each(['unavailable', 'invalid'])('does not invent an IMDb ID when the mapping is %s', async (status) => {
  const tmdb = new TmdbId(155, undefined, undefined);
  const getImdbId = jest.spyOn(ids, 'getImdbId');
  if (status === 'unavailable') {
    getImdbId.mockRejectedValue(new Error('No external ID'));
  } else {
    getImdbId.mockResolvedValue(new ImdbId('', undefined, undefined));
  }
  const download = jest.spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(Response.json([{ file: url('tmdb-only'), label: 'EN' }]))
    .mockRejectedValueOnce(new Error('Catalog unavailable'));

  const result = await getTitleSubtitles(createSubtitleClient(fetcher), ctx, tmdb);
  expect(result.map(track => track.url)).toEqual([url('tmdb-only')]);
  expect(download.mock.calls.map(([input]) => input)).toEqual([
    'https://sub.vdrk.site/v1/movie/155',
    'https://sub.vdrk.site/v2/movie/155',
  ]);
});

test('normalizes language codes, names and numbered labels while preserving unknown labels', async () => {
  const tracks = [
    { file: url('english'), label: ' English2 ' },
    { url: url('portuguese'), language: 'PT-BR' },
    { url: url('brazilian'), name: 'Brazilian [CC]' },
    { url: url('english'), label: 'duplicate' },
    { url: url('other'), label: 'TLH' },
    { url: url('unknown'), label: 'Unknown dialect 2' },
    { url: url('numeric'), label: '42' },
    { url: url('unlabeled') },
    { url: url('bengali'), label: 'Bengali' },
    { url: url('bengali2'), label: 'bn' },
    { url: url('spanish'), label: 'Latin American Spanish' },
    { url: url('finnish'), label: 'Finnish' },
    { url: url('swedish'), label: 'Swedish' },
    { url: url('latvian'), label: 'Latvian Hi' },
  ];

  const subtitles = await getStreamSubtitles(tracks);
  expect(subtitles.map(({ url: href, lang }) => [href, lang])).toStrictEqual([
    [url('english'), 'eng'], [url('portuguese'), 'por'], [url('other'), 'tlh'],
    [url('unknown'), 'Unknown dialect'], [url('numeric'), '42'], [url('unlabeled'), 'und'], [url('bengali'), 'ben'],
    [url('spanish'), 'spa'], [url('finnish'), 'fin'], [url('swedish'), 'swe'], [url('latvian'), 'lav'],
    [url('brazilian'), 'por'], [url('bengali2'), 'ben'],
  ]);
  expect(new Set(subtitles.map(track => track.id)).size).toBe(subtitles.length);
});

test('rejects malformed URLs, credentials, inaccessible files and request errors without discarding good tracks', async () => {
  check.mockRejectedValueOnce(new Error('socket closed')).mockResolvedValueOnce(false);
  const subtitles = await getStreamSubtitles([
    {},
    { url: 'captions.vtt' },
    { url: 'ftp://captions.example.com/file' },
    { url: 'https://user@captions.example.com/file' },
    { url: 'https://:pass@captions.example.com/file' },
    { url: url('socket-error') },
    { url: url('blocked') },
    { url: url('good') },
  ]);

  expect(check).toHaveBeenCalledTimes(3);
  expect(subtitles.map(track => track.url)).toStrictEqual([url('good')]);
});

test('caps probes while prioritizing a track for each language over alternatives', async () => {
  const tracks = Array.from({ length: 24 }, (_, i) => ({ file: url(`en-${i}`), label: 'en' }));
  tracks.push({ file: url('polish'), label: 'pl' });

  const subtitles = await getStreamSubtitles(tracks);
  expect(check).toHaveBeenCalledTimes(24);
  expect(subtitles[1]).toMatchObject({ url: url('polish'), lang: 'pol' });
  expect(subtitles.some(track => track.url === url('en-23'))).toBe(false);
});

test('counts numbered Danish variants as one language so Spanish gets a probe', async () => {
  const tracks = Array.from({ length: 25 }, (_, i) => ({ file: url(`dan-${i}`), label: `Danish ${i + 1} [CC]` }));
  tracks.push({ file: url('spanish'), label: 'Spanish' }, { file: url('da'), label: 'da' });

  const subtitles = await getStreamSubtitles(tracks);
  expect(check).toHaveBeenCalledTimes(24);
  expect(subtitles[0]).toMatchObject({ url: url('dan-0'), lang: 'dan' });
  expect(subtitles[1]).toMatchObject({ url: url('spanish'), lang: 'spa' });
  expect(subtitles.slice(2).every(track => track.lang === 'dan')).toBe(true);
});

test.each([
  ['English Hi3', 'eng'],
  ['English CC 2', 'eng'],
  ['English - SDH4 (WebVTT)', 'eng'],
  ['Danish hearing-impaired 12', 'dan'],
  ['Spanish forced SDH2', 'spa'],
])('strips trailing caption markers and numbers from %s', async (label, lang) => {
  const subtitles = await getStreamSubtitles([{ url: url('marked'), label }]);
  expect(subtitles[0]).toMatchObject({ lang });
});

test('deduplicates subtitle lookups per client and distinguishes movies and episodes', async () => {
  const getSubtitles = jest.fn(async () => [{ file: url('title'), label: 'EN' }]);
  const client = { getSubtitles };
  const movie = new TmdbId(15, undefined, undefined);
  const special = new TmdbId(15, 0, 3);

  const [first, second] = await Promise.all([getTitleSubtitles(client, ctx, movie), getTitleSubtitles(client, ctx, movie)]);
  expect(first).toEqual(second);
  expect(first).toHaveLength(1);
  expect(getSubtitles).toHaveBeenCalledTimes(1);
  expect(getSubtitles).toHaveBeenCalledWith(ctx, movie, expect.any(AbortSignal));
  expect(await getTitleSubtitles(client, ctx, special)).toHaveLength(1);
  expect(getSubtitles).toHaveBeenCalledWith(ctx, special, expect.any(AbortSignal));
});

test('subtitle metadata failures leave the stream without subtitles', async () => {
  const getSubtitles = jest.fn().mockRejectedValue(new Error('subtitle service unavailable'));
  const client = { getSubtitles };

  await expect(getTitleSubtitles(client, ctx, new TmdbId(15, undefined, undefined))).resolves.toEqual([]);
  expect(check).not.toHaveBeenCalled();
});

test('malformed subtitle provider data does not reject a title lookup', async () => {
  const malformed = {
    get file(): string {
      throw new Error('Invalid data');
    },
  };
  const client = { getSubtitles: async () => [malformed] };

  await expect(getTitleSubtitles(client, ctx, new TmdbId(15, undefined, undefined))).resolves.toEqual([]);
  expect(check).not.toHaveBeenCalled();
});

test('keeps usable tracks when another probe reaches the shared timeout', async () => {
  const controller = new AbortController();
  const timeout = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
  try {
    check.mockImplementationOnce(async (_url, signal) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('timeout')), { once: true });
    }));
    const result = getStreamSubtitles([{ file: url('slow') }, { file: url('good') }]);
    controller.abort();
    expect((await result).map(track => track.url)).toStrictEqual([url('good')]);
  } finally {
    timeout.mockRestore();
  }
});

test('a subtitle lookup that misses the deadline does not block streams or start late probes', async () => {
  const controller = new AbortController();
  const timeout = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
  try {
    const { promise, resolve } = Promise.withResolvers<SubtitleTrack[]>();
    const result = getTitleSubtitles({ getSubtitles: () => promise }, ctx, new TmdbId(15, undefined, undefined));
    expect(timeout).toHaveBeenCalledWith(9000);
    controller.abort();
    await expect(result).resolves.toEqual([]);
    resolve([{ file: url('late'), label: 'EN' }]);
    await promise;
    expect(check).not.toHaveBeenCalled();
  } finally {
    timeout.mockRestore();
  }
});
