import { ContentType } from 'stremio-addon-sdk';
import { createTestContext } from '../test';
import { FetcherMock } from '../utils';
import { TmdbId } from '../utils/id';
import { createVylaClient, createVylaSources, Vyla, VylaClient, VylaProvider, VylaSdkLoader, VylaStream } from './Vyla';

const ctx = createTestContext();
const fetcher = new FetcherMock('/dev/null');

const PROVIDERS: VylaProvider[] = [
  { key: 'vidlink', label: 'Vidlink' },
  { key: 'vidzee', label: 'VidZee' },
  { key: 'disabled-one', label: 'Disabled', disabled: true },
];

class MockVylaClient implements VylaClient {
  public readonly responses: (VylaStream | { allUrls: VylaStream[] } | null)[] = [];

  public readonly requestedProviders: VylaProvider[];

  public constructor(requestedProviders: VylaProvider[] = PROVIDERS) {
    this.requestedProviders = requestedProviders;
  }

  public getSources(): VylaProvider[] {
    return this.requestedProviders;
  }

  public async getStream(): Promise<VylaStream | { allUrls: VylaStream[] } | null> {
    return this.responses.shift() ?? null;
  }
}

const createSource = (client: VylaClient, provider: VylaProvider = PROVIDERS[0] as VylaProvider): Vyla =>
  new Vyla(fetcher, client, provider);

const fakeSdkLoader = (): { loadSdk: VylaSdkLoader; constructedWith: { tmdbApiKey: string }[] } => {
  const constructedWith: { tmdbApiKey: string }[] = [];

  const loadSdk: VylaSdkLoader = async () => ({
    default: class {
      public constructor(options: { tmdbApiKey: string }) {
        constructedWith.push(options);
      }

      public getSources(): VylaProvider[] {
        return PROVIDERS;
      }

      public async getStream(): Promise<VylaStream | null> {
        return null;
      }
    },
  });

  return { loadSdk, constructedWith };
};

describe('Vyla', () => {
  test('returns HLS stream with quality and playback headers', async () => {
    const client = new MockVylaClient();
    client.responses.push({ url: 'https://cdn.example.com/master.m3u8', quality: '1080p', type: 'hls', headers: { Referer: 'https://vidlink.pro/' } });

    const streams = await createSource(client).handle(ctx, 'movie', new TmdbId(155, undefined, undefined));

    expect(streams).toMatchSnapshot();
    expect(streams[0]?.resolved?.format).toBe('hls');
  });

  test('returns MP4 stream without extra hints', async () => {
    const client = new MockVylaClient();
    client.responses.push({ url: 'https://cdn.example.com/movie.mp4', quality: 'auto', type: 'mp4' });

    const streams = await createSource(client).handle(ctx, 'movie', new TmdbId(156, undefined, undefined));

    expect(streams).toMatchSnapshot();
    expect(streams[0]?.resolved?.format).toBe('mp4');
  });

  test('returns every URL of a multi URL provider', async () => {
    const client = new MockVylaClient();
    client.responses.push({
      allUrls: [
        { url: 'https://cdn.example.com/720p.m3u8', quality: '720p', type: 'hls' },
        { url: 'https://cdn.example.com/master.m3u8', type: 'hls' },
      ],
    });

    const streams = await createSource(client).handle(ctx, 'series', new TmdbId(1399, 1, 1));

    expect(streams).toMatchSnapshot();
    expect(streams).toHaveLength(2);
  });

  test('returns no streams if the provider has nothing', async () => {
    const client = new MockVylaClient();
    client.responses.push(null);

    const streams = await createSource(client).handle(ctx, 'movie', new TmdbId(157, undefined, undefined));

    expect(streams).toStrictEqual([]);
  });

  test('queries the provider with the TMDB id, season and episode', async () => {
    const client = new MockVylaClient();
    const getStream = jest.spyOn(client, 'getStream').mockResolvedValue({ url: 'https://cdn.example.com/master.m3u8', quality: '1080p', type: 'hls' });

    await createSource(client).handle(ctx, 'series', new TmdbId(1399, 2, 3));

    expect(getStream).toHaveBeenCalledWith('vidlink', '1399', 2, 3, undefined);
  });
});

describe('createVylaClient', () => {
  const originalTmdbApiKey = process.env['VYLA_TMDB_API_KEY'];
  const originalEnabled = process.env['VYLA_ENABLED'];

  afterEach(() => {
    if (originalTmdbApiKey === undefined) {
      delete process.env['VYLA_TMDB_API_KEY'];
    } else {
      process.env['VYLA_TMDB_API_KEY'] = originalTmdbApiKey;
    }

    if (originalEnabled === undefined) {
      delete process.env['VYLA_ENABLED'];
    } else {
      process.env['VYLA_ENABLED'] = originalEnabled;
    }
  });

  test('returns undefined without a TMDB API key', async () => {
    delete process.env['VYLA_TMDB_API_KEY'];

    expect(await createVylaClient()).toBeUndefined();
  });

  test('returns undefined if the provider pack is disabled', async () => {
    process.env['VYLA_TMDB_API_KEY'] = 'tmdb-key';
    process.env['VYLA_ENABLED'] = 'off';

    expect(await createVylaClient(fakeSdkLoader().loadSdk)).toBeUndefined();
  });

  test('creates a client with the configured TMDB API key', async () => {
    process.env['VYLA_TMDB_API_KEY'] = 'tmdb-key';
    delete process.env['VYLA_ENABLED'];

    const { loadSdk, constructedWith } = fakeSdkLoader();
    const client = await createVylaClient(loadSdk);

    expect(client?.getSources(false)).toStrictEqual(PROVIDERS);
    expect(constructedWith).toStrictEqual([{ tmdbApiKey: 'tmdb-key' }]);
  });
});

describe('createVylaSources', () => {
  const originalTmdbApiKey = process.env['VYLA_TMDB_API_KEY'];
  const originalProviders = process.env['VYLA_PROVIDERS'];

  afterEach(() => {
    if (originalTmdbApiKey === undefined) {
      delete process.env['VYLA_TMDB_API_KEY'];
    } else {
      process.env['VYLA_TMDB_API_KEY'] = originalTmdbApiKey;
    }

    if (originalProviders === undefined) {
      delete process.env['VYLA_PROVIDERS'];
    } else {
      process.env['VYLA_PROVIDERS'] = originalProviders;
    }
  });

  test('returns no sources without a TMDB API key', async () => {
    delete process.env['VYLA_TMDB_API_KEY'];

    expect(await createVylaSources(fetcher, fakeSdkLoader().loadSdk)).toStrictEqual([]);
  });

  test('uses the default providers if none are configured', async () => {
    process.env['VYLA_TMDB_API_KEY'] = 'tmdb-key';
    delete process.env['VYLA_PROVIDERS'];

    const sources = await createVylaSources(fetcher, fakeSdkLoader().loadSdk);

    expect(sources.map(source => source.id)).toStrictEqual(['vyla-vidlink', 'vyla-vidzee']);
  });

  test('uses the configured providers and skips unknown or disabled ones', async () => {
    process.env['VYLA_TMDB_API_KEY'] = 'tmdb-key';
    process.env['VYLA_PROVIDERS'] = 'vidzee, missing-provider, disabled-one, vidlink';

    const sources = await createVylaSources(fetcher, fakeSdkLoader().loadSdk);

    expect(sources.map(source => source.id)).toStrictEqual(['vyla-vidzee', 'vyla-vidlink']);
    expect(sources.map(source => source.label)).toStrictEqual(['Vyla VidZee', 'Vyla Vidlink']);
    expect(sources.map(source => source.contentTypes)).toStrictEqual<ContentType[][]>([['movie', 'series'], ['movie', 'series']]);
  });
});
