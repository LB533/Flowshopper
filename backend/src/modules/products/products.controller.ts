import type { RequestHandler } from 'express';
import { optionalVillagerId } from '../../middlewares/auth.js';
import { productIdSchema, productSearchSchema } from './products.schemas.js';
import { getCatalogFilters, getProduct, searchProducts } from './products.service.js';

/** GET /products: the search bar, its filters and the pagination. */
export const listProducts: RequestHandler = async (req, res) => {
  const data = await searchProducts(productSearchSchema.parse(req.query), optionalVillagerId(res));
  res.status(200).json({ success: true, code: 200, data });
};

/** GET /products/filters: the values the search filters can take. */
export const listProductFilters: RequestHandler = async (_req, res) => {
  const data = await getCatalogFilters();
  res.status(200).json({ success: true, code: 200, data });
};

/** GET /products/:id: the page of one product. */
export const showProduct: RequestHandler = async (req, res) => {
  const { id } = productIdSchema.parse(req.params);
  const data = await getProduct(id);
  res.status(200).json({ success: true, code: 200, data });
};
