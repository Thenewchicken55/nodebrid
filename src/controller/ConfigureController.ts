import { Request, Response, Router } from 'express';
import { Extractor } from '../extractor';
import { landingTemplate } from '../landingTemplate';
import { Source } from '../source';
import { getVylaStatus } from '../source/Vyla';
import { Config } from '../types';
import { buildManifest, envGet, parseConfigParam } from '../utils';

export class ConfigureController {
  public readonly router: Router;

  private readonly sources: Source[];
  private readonly extractors: Extractor[];

  public constructor(sources: Source[], extractors: Extractor[]) {
    this.router = Router();

    this.sources = sources;
    this.extractors = extractors;

    this.router.get('/configure', this.getConfigure.bind(this));
    this.router.get('/:config/configure', this.getConfigure.bind(this));
  }

  private getConfigure(req: Request, res: Response) {
    const config: Config = parseConfigParam(req.params['config'] as string | undefined);

    const manifest = buildManifest(this.sources, this.extractors, config);

    // Stremio deep links are HTTPS-only, so the page needs to know how it is actually reached
    const installBase = envGet('PUBLIC_URL') || `${req.protocol}://${req.get('host')}`;

    res.setHeader('content-type', 'text/html');
    res.send(landingTemplate(manifest, { vylaStatus: getVylaStatus(), installBase, config }));
  };
}
