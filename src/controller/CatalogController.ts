import { Request, Response, Router } from 'express';
import { MetaDetail } from 'stremio-addon-sdk';
import winston from 'winston';
import { CatalogType } from '../types';
import { contextFromRequestAndResponse, Fetcher, findImdbId, getCinemetaCatalogPage, getTmdbCatalogPage, searchTmdbPage } from '../utils';
import { CATALOG_PAGE_SIZE, CatalogDefinition, CATALOGS, toMetaPreview } from '../utils/catalog';
import { envGet } from '../utils/env';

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
    const { skip, search } = this.parseExtra(req);

    this.logger.info(`Catalog "${catalog.id}" skip ${skip} for ip ${ctx.ip}`, ctx);

    try {
      const metas = envGet('TMDB_ACCESS_TOKEN')
        ? await this.getTmdbMetas(ctx, type, catalog, skip, search)
        : await getCinemetaCatalogPage(ctx, this.fetcher, type, catalog.list, skip, search);

      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json({ metas });
    } catch (error) {
      this.logger.error(`Catalog "${catalog.id}" failed: ${error}`, ctx);
      res.status(502).json({ metas: [] });
    }
  };

  private async getTmdbMetas(
    ctx: ReturnType<typeof contextFromRequestAndResponse>,
    type: CatalogType,
    catalog: CatalogDefinition,
    skip: number,
    search: string | undefined,
  ): Promise<MetaDetail[]> {
    const items = catalog.list === 'search'
      ? search ? await searchTmdbPage(ctx, this.fetcher, type, search, this.pageFromSkip(skip)) : []
      : await getTmdbCatalogPage(ctx, this.fetcher, type, catalog.list, this.pageFromSkip(skip));

    return (await Promise.all(items.map(async (item) => {
      const imdbId = await findImdbId(ctx, this.fetcher, type, item.id);

      return imdbId === undefined ? undefined : toMetaPreview(type, item, imdbId);
    }))).filter((meta): meta is MetaDetail => meta !== undefined);
  }

  private pageFromSkip(skip: number): number {
    return Number.isFinite(skip) ? Math.floor(skip / CATALOG_PAGE_SIZE) + 1 : 1;
  }

  private parseExtra(req: Request): { skip: number; search: string | undefined } {
    const rawExtra = req.params['extra'];
    const extra = new URLSearchParams(typeof rawExtra === 'string' ? rawExtra : '');
    const search = extra.get('search') ?? this.queryValue(req, 'search');
    const skip = parseInt(extra.get('skip') ?? this.queryValue(req, 'skip') ?? '0', 10);

    return {
      skip: Number.isFinite(skip) ? skip : 0,
      search,
    };
  };

  private queryValue(req: Request, name: string): string | undefined {
    const value = req.query[name];

    return typeof value === 'string' ? value : undefined;
  }
}
