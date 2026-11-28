import { lookup } from 'node:dns/promises';
import { Readable } from 'node:stream';
import axios, { AxiosHeaders, AxiosInstance, AxiosRequestConfig, LookupAddress } from 'axios';
import { Format } from '../types';
import { checkSubtitle, checkVylaPlayback } from './MediaProbe';

jest.mock('node:dns/promises');
jest.mock('axios', () => ({
  ...jest.requireActual<typeof import('axios')>('axios'),
  __esModule: true,
  default: { create: jest.fn(() => ({ get: jest.fn() })) },
}));

const createCall = jest.mocked(axios.create).mock.calls[0]?.[0];
const created = jest.mocked(axios.create).mock.results[0]?.value as AxiosInstance;
const get = jest.mocked(created.get);
const url = new URL('https://cdn.example.com/file');
const media = '#EXTM3U\n#EXTINF:8,\nsegment.ts\n';
const master = '#EXTM3U\r\n#EXT-X-STREAM-INF:BANDWIDTH=1200\r\nchild/index.m3u8\r\n#EXT-X-STREAM-INF:BANDWIDTH=2000\r\nignored.m3u8';

const response = (status: number, body = '', headers: Record<string, string> = {}) => ({
  status,
  headers,
  data: Readable.from([Buffer.from(body)]),
});

type ProbeOptions = Omit<AxiosRequestConfig, 'headers'> & { headers: InstanceType<typeof AxiosHeaders> };
const optionsAt = (index: number): ProbeOptions => get.mock.calls[index]?.[1] as ProbeOptions;

beforeEach(() => get.mockReset());

test('uses a streamed non-proxied request, accepts range and ordinary success, and closes the transfer', async () => {
  expect(createCall).toMatchObject({ responseType: 'stream', proxy: false, maxRedirects: 0 });
  expect(createCall?.validateStatus?.(403)).toBe(true);
  const partial = response(206, 'video bytes');
  get.mockResolvedValueOnce(partial).mockResolvedValueOnce(response(200, 'video bytes'));

  await expect(checkVylaPlayback(url, Format.mp4, { Referer: 'https://example.com/' })).resolves.toBe(Format.mp4);
  await expect(checkVylaPlayback(url, Format.mp4)).resolves.toBe(Format.mp4);
  expect(optionsAt(0).headers.toJSON()).toEqual({ Referer: 'https://example.com/', Range: 'bytes=0-4095' });
  expect(partial.data.destroyed).toBe(true);
});

test('does not follow subtitle redirects that would send credentials', async () => {
  get.mockResolvedValueOnce(response(302, '', { location: 'https://user:password@cdn.example.com/caption.vtt' }));
  await expect(checkSubtitle(url, new AbortController().signal)).resolves.toBe(false);
  expect(get).toHaveBeenCalledTimes(1);
  get.mockResolvedValueOnce(response(302, '', { location: 'https://:password@cdn.example.com/caption.vtt' }));
  await expect(checkSubtitle(url, new AbortController().signal)).resolves.toBe(false);
  expect(get).toHaveBeenCalledTimes(2);
});

test.each([200, 206])('requires MP4 bytes even with HTTP %d', async (status) => {
  const empty = response(status);
  get.mockResolvedValueOnce(empty).mockResolvedValueOnce(response(status, 'a'));

  await expect(checkVylaPlayback(url, Format.mp4)).resolves.toBeUndefined();
  expect(empty.data.destroyed).toBe(true);
  await expect(checkVylaPlayback(url, Format.mp4)).resolves.toBe(Format.mp4);
});

test('follows a redirect and checks the first relative variant with the same deadline and provider headers', async () => {
  const redirected = 'https://redirect.example.com/hls/master.m3u8';
  const headers = { Referer: 'https://example.com/' };
  get.mockResolvedValueOnce(response(302, '', { location: redirected }))
    .mockResolvedValueOnce(response(200, master))
    .mockResolvedValueOnce(response(200, media));
  const timeout = jest.spyOn(AbortSignal, 'timeout');
  try {
    await expect(checkVylaPlayback(url, Format.hls, headers)).resolves.toBe(Format.hls);
    expect(timeout).toHaveBeenCalledWith(2500);
    expect(get.mock.calls.map(([target]) => target)).toStrictEqual([url.href, redirected, 'https://redirect.example.com/hls/child/index.m3u8']);
    expect(optionsAt(2).signal).toBe(optionsAt(0).signal);
    expect(optionsAt(2).headers.toJSON()).toEqual(headers);
  } finally {
    timeout.mockRestore();
  }
});

test('detects an extensionless HLS playlist returned as text/plain by a provider reporting MP4', async () => {
  get.mockResolvedValueOnce(response(200, master, { 'content-type': 'text/plain' })).mockResolvedValueOnce(response(200, media));

  await expect(checkVylaPlayback(url, Format.mp4)).resolves.toBe(Format.hls);
  expect(optionsAt(0).headers.get('Range')).toBe('bytes=0-4095');
  expect(optionsAt(1).headers.has('Range')).toBe(false);
});

test('accepts a media playlist without opening its first segment', async () => {
  get.mockResolvedValueOnce(response(200, media));

  await expect(checkVylaPlayback(url, Format.hls)).resolves.toBe(Format.hls);
  expect(get).toHaveBeenCalledTimes(1);
});

test.each([
  [Format.mp4, response(403)],
  [Format.mp4, response(200, 'Not a file', { 'content-type': 'text/html; charset=utf8' })],
  [Format.hls, response(200, 'Not a playlist')],
  [Format.hls, response(200, '#EXTM3U\n# nothing to play')],
])('rejects a failed or invalid %s response', async (format, upstream) => {
  get.mockResolvedValueOnce(upstream);

  await expect(checkVylaPlayback(url, format)).resolves.toBeUndefined();
  expect(upstream.data.destroyed).toBe(true);
});

test.each([response(403), response(200, 'Not a playlist')])('rejects a broken variant', async (variant) => {
  get.mockResolvedValueOnce(response(200, master)).mockResolvedValueOnce(variant);

  await expect(checkVylaPlayback(url, Format.hls)).resolves.toBeUndefined();
});

test.each([
  '#EXTM3U\n#EXT-X-ENDLIST\n',
  '#EXTM3U\nsegment.ts\n',
  '#EXTM3U\n#EXTINF:8,\n#EXT-X-ENDLIST\n',
])('rejects an HLS variant without a complete media segment: %j', async (playlist) => {
  get.mockResolvedValueOnce(response(200, master)).mockResolvedValueOnce(response(200, playlist));

  await expect(checkVylaPlayback(url, Format.hls)).resolves.toBeUndefined();
  expect(get).toHaveBeenCalledTimes(2);
});

test('limits playlist reads and redirects', async () => {
  get.mockResolvedValueOnce(response(200, '#EXTM3U\n#' + 'A'.repeat(65536) + '\nfile.ts'));
  await expect(checkVylaPlayback(url, Format.hls)).resolves.toBeUndefined();

  get.mockImplementation(async () => response(302, '', { location: '/loop' }));
  await expect(checkVylaPlayback(url, Format.hls)).resolves.toBeUndefined();
  expect(get).toHaveBeenCalledTimes(5);
});

test.each(['ftp://cdn.example.com/video', 'http://127.0.0.1/private', 'http://[::ffff:127.0.0.1]/private', 'http://[2002:7f00:1::]/private'])('does not fetch %s', async (target) => {
  await expect(checkVylaPlayback(new URL(target), Format.mp4)).resolves.toBeUndefined();
  expect(get).not.toHaveBeenCalled();
});

test('blocks redirects and child requests to private addresses', async () => {
  get.mockResolvedValueOnce(response(302, '', { location: 'http://169.254.169.254/private' }));
  await expect(checkVylaPlayback(url, Format.mp4)).resolves.toBeUndefined();

  get.mockResolvedValueOnce(response(200, '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1200\nhttp://192.168.1.2/playlist'));
  await expect(checkVylaPlayback(url, Format.hls)).resolves.toBeUndefined();
  expect(get).toHaveBeenCalledTimes(2);
});

test('pins connections to public DNS results', async () => {
  const privateAddress: LookupAddress = { address: '127.0.0.1', family: 4 };
  const publicAddress: LookupAddress = { address: '2606:4700::1111', family: 6 };
  jest.mocked(lookup as (hostname: string, options: { all: true }) => Promise<LookupAddress[]>)
    .mockResolvedValueOnce([privateAddress, publicAddress]).mockResolvedValueOnce([privateAddress]);
  get.mockResolvedValueOnce(response(206, 'video bytes'));
  await expect(checkVylaPlayback(url, Format.mp4)).resolves.toBe(Format.mp4);

  const resolveHost = optionsAt(0).lookup as (hostname: string) => Promise<LookupAddress[]>;
  await expect(resolveHost(url.hostname)).resolves.toStrictEqual([publicAddress]);
  await expect(resolveHost(url.hostname)).rejects.toThrow('No public address');
});

test.each([
  [200, '\uFEFFWEBVTT\n\n00:00.000 --> 00:01.000\nHello', true],
  [200, '1\r\n00:00:02,000 --> 00:00:04,000\r\nHello', true],
  [200, '#EXTM3U\n#EXTINF:5,\nsubtitle-segment.vtt', false],
  [403, 'WEBVTT', false],
])('checks subtitle content without playback headers (HTTP %d, %j)', async (status, body, ok) => {
  get.mockResolvedValueOnce(response(status, body));

  await expect(checkSubtitle(url, new AbortController().signal)).resolves.toBe(ok);
  expect(optionsAt(0).headers.toJSON()).toEqual({});
});
