import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { GetAssetCatalog } from '../../application/use-cases/get-asset-catalog';
import { GetAssetCatalogQuery } from '../../application/queries/get-asset-catalog.query';

@QueryHandler(GetAssetCatalogQuery)
export class GetAssetCatalogHandler implements IQueryHandler<GetAssetCatalogQuery> {
  constructor(private readonly getAssetCatalog: GetAssetCatalog) {}

  execute() {
    return this.getAssetCatalog.execute();
  }
}
