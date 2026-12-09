import { Router } from 'express';
import {
  requireBackofficeDataAuth,
  requireBackofficeDataRole,
} from '../../middlewares/backoffice-data-auth.js';
import { getCustomer, getCustomers, getDataFlow, getUsage } from './backoffice-data.controller.js';

export const backofficeDataRouter = Router();

backofficeDataRouter.use(requireBackofficeDataAuth);

backofficeDataRouter.get(
  '/customers',
  requireBackofficeDataRole('DATA_STEWARD', 'ADMIN'),
  getCustomers,
);

backofficeDataRouter.get(
  '/customers/:pseudonym',
  requireBackofficeDataRole('DATA_STEWARD', 'ADMIN'),
  getCustomer,
);

backofficeDataRouter.get('/usage', requireBackofficeDataRole('PRODUCT_ANALYST', 'ADMIN'), getUsage);

backofficeDataRouter.get('/flow', requireBackofficeDataRole('DATA_STEWARD', 'ADMIN'), getDataFlow);
