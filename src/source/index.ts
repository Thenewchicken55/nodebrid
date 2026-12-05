import { envGet, Fetcher } from '../utils';
import { AutoEmbed } from './AutoEmbed';
import { CineHDPlus } from './CineHDPlus';
import { Cuevana } from './Cuevana';
import { DahmerMovies } from './DahmerMovies';
import { Einschalten } from './Einschalten';
import { EmbedWave } from './EmbedWave';
import { Eurostreaming } from './Eurostreaming';
import { FourKHDHub } from './FourKHDHub';
import { Frembed } from './Frembed';
import { FrenchCloud } from './FrenchCloud';
import { HDHub4u } from './HDHub4u';
import { HomeCine } from './HomeCine';
import { KinoGer } from './KinoGer';
import { Kokoshka } from './Kokoshka';
import { MegaKino } from './MegaKino';
import { MeineCloud } from './MeineCloud';
import { MostraGuarda } from './MostraGuarda';
import { MoviesApi } from './MoviesApi';
import { Movix } from './Movix';
import { MultiEmbed } from './MultiEmbed';
import { NetMirror } from './NetMirror';
import { Nontongo } from './Nontongo';
import { PStream } from './PStream';
import { RgShows } from './RgShows';
import { SmashyStream } from './SmashyStream';
import { Source } from './Source';
import { StreamFlix } from './StreamFlix';
import { StreamKiste } from './StreamKiste';
import { TwoEmbed } from './TwoEmbed';
import { VaPlayer } from './VaPlayer';
import { VerHdLink } from './VerHdLink';
import { VidCore } from './VidCore';
import { VidEasy } from './VidEasy';
import { VidFast } from './VidFast';
import { VidKing } from './VidKing';
import { VidLink } from './VidLink';
import { VidNest } from './VidNest';
import { VidSrc } from './VidSrc';
import { VidSrcCc } from './VidSrcCc';
import { VidSrcFyi } from './VidSrcFyi';
import { VidSrcPm } from './VidSrcPm';
import { VidSrcTo } from './VidSrcTo';
import { VidSrcWiki } from './VidSrcWiki';
import { Vidy } from './Vidy';
import { VidZee } from './VidZee';
import { VixSrc } from './VixSrc';

export * from './Source';

export const createSources = (fetcher: Fetcher): Source[] => {
  const disabledSources = envGet('DISABLED_SOURCES')?.split(',') ?? [];

  return [
    // multi
    new FourKHDHub(fetcher),
    new HDHub4u(fetcher),
    new VixSrc(fetcher),
    new VidSrc(),
    new VidSrcFyi(fetcher),
    new VidSrcPm(fetcher),
    new VidSrcTo(fetcher),
    new VidSrcCc(fetcher),
    new VidSrcWiki(fetcher),
    new VidZee(fetcher),
    new EmbedWave(fetcher),
    new MultiEmbed(fetcher),
    new TwoEmbed(fetcher),
    new AutoEmbed(fetcher),
    new SmashyStream(fetcher),
    new PStream(fetcher),
    new VidEasy(fetcher),
    new Nontongo(fetcher),
    new MoviesApi(fetcher),
    new Vidy(),
    new VidLink(),
    new VidKing(),
    new VidFast(),
    new VidCore(),
    new VidNest(),
    new RgShows(fetcher),
    // direct stream sources
    new StreamFlix(fetcher),
    new VaPlayer(fetcher),
    new NetMirror(fetcher),
    new DahmerMovies(fetcher),
    // AL
    new Kokoshka(fetcher),
    // ES / MX
    new CineHDPlus(fetcher),
    new Cuevana(fetcher),
    new HomeCine(fetcher),
    new VerHdLink(fetcher),
    // DE
    new Einschalten(fetcher),
    new KinoGer(fetcher),
    new MegaKino(fetcher),
    new MeineCloud(fetcher),
    new StreamKiste(fetcher),
    // FR
    new Frembed(fetcher),
    new FrenchCloud(fetcher),
    new Movix(fetcher),
    // IT
    new Eurostreaming(fetcher),
    new MostraGuarda(fetcher),
  ].filter(source => !disabledSources.includes(source.id));
};
