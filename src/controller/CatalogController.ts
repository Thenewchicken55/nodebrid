import { Request, Response, Router } from 'express';
import { MetaDetail } from 'stremio-addon-sdk';
import winston from 'winston';
import { CatalogType } from '../types';
import { contextFromRequestAndResponse, Fetcher, findImdbId, getTmdbCatalogPage, searchTmdbPage } from '../utils';
import { CATALOG_PAGE_SIZE, CATALOGS, toMetaPreview } from '../utils/catalog';

export class CatalogController {
  public readonly router: Router;

  private readonly logger: winston.Logger;

  private readonly fetcher: Fetcher;

  public constructor(logger: winston.Logger, fetcher: Fetcher) {
    this.router = Router();

    this.logger = logger;
    this.fetcher = fetcher;

    this.router.get('/catalog/:type/:id.json', this.getCatalog.bind(this));
    this.router.get('/catalog/:type/:id/:extra.json', this.getCatalog.bind(this));
    this.router.get('/:config/catalog/:type/:id.json', this.getCatalog.bind(this));
    this.router.get('/:config/catalog/:type/:id/:extra.json', this.getCatalog.bind(this));
  }

  private async getCatalog(req: Request, res: Response): Promise<void> {
    const type = req.params['type'] as CatalogType;
    const catalog = CATALOGS.find(definition => definition.id === req.params['id'] && definition.type === type);

    if (!catalog) {
      res.status(404).json({ metas: [] });

      return;
    }

    const ctx = contextFromRequestAndResponse(req, res);
    const { page, search } = this.parseExtra(req);

    this.logger.info(`Catalog "${catalog.id}" page ${page} for ip ${ctx.ip}`, ctx);

    try {
      const items = catalog.list === 'search'
        ? search ? await searchTmdbPage(ctx, this.fetcher, type, search, page) : []
        : await getTmdbCatalogPage(ctx, this.fetcher, type, catalog.list, page);

      const metas = (await Promise.all(items.map(async (item) => {
        const imdbId = await findImdbId(ctx, this.fetcher, type, item.id);

        return imdbId === undefined ? undefined : toMetaPreview(type, item, imdbId);
      }))).filter((meta): meta is MetaDetail => meta !== undefined);

      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json({ metas });
    } catch (error) {
      this.logger.error(`Catalog "${catalog.id}" failed: ${error}`, ctx);
      res.status(502).json({ metas: [] });
    }
  };

  private parseExtra(req: Request): { page: number; search: string | undefined } {
    const rawExtra = req.params['extra'];
    const extra = new URLSearchParams(typeof rawExtra === 'string' ? rawExtra : '');
    const search = extra.get('search') ?? this.queryValue(req, 'search');
    const skip = parseInt(extra.get('skip') ?? this.queryValue(req, 'skip') ?? '0', 10);

    return {
      page: Number.isFinite(skip) ? Math.floor(skip / CATALOG_PAGE_SIZE) + 1 : 1,
      search,
    };
  };

  private queryValue(req: Request, name: string): string | undefined {
    const value = req.query[name];

    return typeof value === 'string' ? value : undefined;
  };
}
