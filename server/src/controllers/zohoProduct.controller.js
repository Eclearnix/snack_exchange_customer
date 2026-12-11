import * as zohoProductService from '../services/zohoProduct.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/zoho/products
 */
export const getZohoProductMappings = async (_req, res, next) => {
  try {
    const data = await zohoProductService.listZohoProductMappings();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Zoho product mappings retrieved',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/zoho/products/remote
 */
export const getRemoteZohoItems = async (req, res, next) => {
  try {
    const items = await zohoProductService.listRemoteZohoItemsWithMapping({
      searchText: req.query.search || '',
    });
    return sendSuccess(res, {
      statusCode: 200,
      message: `Fetched ${items.length} item(s) from Zoho POS`,
      data: { items },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/zoho/products/sync
 */
export const syncZohoProducts = async (req, res, next) => {
  try {
    const data = await zohoProductService.syncProductsFromZoho(req.user, {
      importNew: Boolean(req.body?.importNew),
    });
    return sendSuccess(res, {
      statusCode: 200,
      message: data.message,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/zoho/products/:productId/map
 */
export const mapProductToZoho = async (req, res, next) => {
  try {
    const data = await zohoProductService.mapProductToZohoItem(
      req.params.productId,
      req.body,
      req.user
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: data.product?.zohoItemId
        ? `Mapped ${data.product.name} to Zoho Item ${data.product.zohoItemId}`
        : `Unlinked ${data.product?.name} from Zoho POS`,
      data,
    });
  } catch (error) {
    return next(error);
  }
};
