import { Router } from 'express';
import { requireBackofficeAuth } from '../../middlewares/backoffice-auth.js';
import { getSales, getStock, getStockAlertList } from './backoffice.controller.js';

export const backofficeRouter = Router();

backofficeRouter.use(requireBackofficeAuth);

backofficeRouter.get('/sales', getSales);
backofficeRouter.get('/stock', getStock);
backofficeRouter.get('/stock/alerts', getStockAlertList);
