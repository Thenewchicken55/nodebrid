import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import axios, { AxiosHeaders } from 'axios';
import { Format } from '../types';

const probe = axios.create({ proxy: false, maxRedirects: 0, responseType: 'stream', validateStatus: () => true });
const timeoutMs = 2500;
const maxPlaylistBytes = 64 * 1024;
const privateAddresses = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
] as const) {
  privateAddresses.addSubnet(address, prefix);
}
const globalIpv6 = new BlockList();
globalIpv6.addSubnet('2000::', 3, 'ipv6');
privateAddresses.addSubnet('2001::', 32, 'ipv6');
privateAddresses.addSubnet('2002::', 16, 'ipv6');

const isPublic = (address: string, family: number): boolean => family === 4
  ? !privateAddresses.check(address)
  : globalIpv6.check(address, 'ipv6') && !privateAddresses.check(address, 'ipv6');

const publicLookup = async (hostname: string) => {
  const addresses = (await lookup(hostname, { all: true })).filter(({ address, family }) => isPublic(address, family));
  if (!addresses.length) {
    throw new Error('No public address for media probe');
  }

  return addresses;
};

const readProbe = async (url: URL, headers: InstanceType<typeof AxiosHeaders>, signal: AbortSignal, detectPlaylist: boolean, maxBytes = maxPlaylistBytes, redirects = 0): Promise<{ url: URL; text: string } | undefined> => {
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const ipVersion = isIP(hostname);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || (ipVersion !== 0 && !isPublic(hostname, ipVersion))) {
    return;
  }

  const response = await probe.get<NodeJS.ReadableStream & { destroy(): void }>(url.href, { headers, signal, lookup: publicLookup });
  try {
    if ([301, 302, 303, 307, 308].includes(response.status) && response.headers['location'] && redirects < 3) {
      response.data.destroy();
      return await readProbe(new URL(response.headers['location'], url), headers, signal, detectPlaylist, maxBytes, redirects + 1);
    }

    if (![200, 206].includes(response.status) || /^text\/html\b/i.test(String(response.headers['content-type']))) {
      return;
    }

    let text = '';
    let bytes = 0;
    const decoder = new TextDecoder();
    for await (const chunk of response.data) {
      const buffer = (chunk as Buffer).subarray(0, maxBytes - bytes);
      text += decoder.decode(buffer, { stream: true });
      bytes += buffer.length;

      if (detectPlaylist && text.trimStart().length >= 7 && !text.trimStart().startsWith('#EXTM3U')) {
        return { url, text: '' };
      }
      if (bytes === maxBytes) {
        break;
      }
    }

    if (bytes === 0) {
      return;
    }

    return { url, text: text.trimStart() };
  } finally {
    response.data.destroy();
  }
};

export const checkSubtitle = async (url: URL, signal: AbortSignal): Promise<boolean> => {
  const subtitle = await readProbe(url, new AxiosHeaders(), signal, false, 1024);
  return subtitle !== undefined && (/^WEBVTT(?:\s|$)/.test(subtitle.text) || /^\d+\s*\r?\n\d{2}:\d{2}:\d{2}[,.]\d{3}\s+-->/.test(subtitle.text));
};

const playlistLines = (playlist: string): string[] => playlist.split(/\r?\n/).map(line => line.trim());

const firstUriAfter = (lines: string[], index: number): string | undefined => lines.slice(index + 1).find(line => line && !line.startsWith('#'));

export const checkVylaPlayback = async (url: URL, format: Format, requestHeaders?: Record<string, string>): Promise<Format | undefined> => {
  const signal = AbortSignal.timeout(timeoutMs);
  const headers = new AxiosHeaders(requestHeaders);
  const expectHls = format === Format.hls;
  const root = await readProbe(url, expectHls ? headers : new AxiosHeaders(headers).set('Range', 'bytes=0-4095'), signal, !expectHls);
  if (!root) {
    return;
  }

  if (!root.text.startsWith('#EXTM3U')) {
    return expectHls ? undefined : Format.mp4;
  }

  const lines = playlistLines(root.text);
  const variantIndex = lines.findIndex(line => line.startsWith('#EXT-X-STREAM-INF:'));
  const uri = firstUriAfter(lines, variantIndex);
  if (!uri) {
    return;
  }

  if (variantIndex >= 0) {
    const child = await readProbe(new URL(uri, root.url), headers, signal, false);
    if (!child?.text.startsWith('#EXTM3U')) {
      return;
    }

    const childLines = playlistLines(child.text);
    const segmentIndex = childLines.findIndex(line => line.startsWith('#EXTINF:'));
    if (segmentIndex < 0 || !firstUriAfter(childLines, segmentIndex)) {
      return;
    }
  }

  return Format.hls;
};
