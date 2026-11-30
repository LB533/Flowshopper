import { Router } from 'express';
import { listProductFilters, listProducts, showProduct } from './products.controller.js';

export const productsRouter = Router();

productsRouter.get('/', listProducts);
// Before '/:id', so that "filters" is not read as a product id.
productsRouter.get('/filters', listProductFilters);
productsRouter.get('/:id', showProduct);
