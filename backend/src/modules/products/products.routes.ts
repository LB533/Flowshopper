import { Router } from 'express';
import { optionalAuth } from '../../middlewares/auth.js';
import { listProductFilters, listProducts, showProduct } from './products.controller.js';

export const productsRouter = Router();

// Visitors too: the villager, when there is one, only changes the order of a search.
productsRouter.get('/', optionalAuth, listProducts);
// Before '/:id', so that "filters" is not read as a product id.
productsRouter.get('/filters', listProductFilters);
productsRouter.get('/:id', showProduct);
