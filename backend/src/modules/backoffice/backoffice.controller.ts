import type { RequestHandler } from 'express';
import { salesQuerySchema } from './backoffice.schemas.js';
import { getSalesDashboard, getStockAlerts, getStockDashboard } from './backoffice.service.js';

/** Returns sales indicators for the requested period. */
export const getSales: RequestHandler = async (req, res) => {
  const query = salesQuerySchema.parse(req.query);
  const data = await getSalesDashboard(query);

  res.status(200).json({ success: true, code: 200, data });
};

/** Returns stock levels and their equivalent chart and table datasets. */
export const getStock: RequestHandler = async (_req, res) => {
  const data = await getStockDashboard();

  res.status(200).json({ success: true, code: 200, data });
};

/** Returns products that currently require a stock alert. */
export const getStockAlertList: RequestHandler = async (_req, res) => {
  const data = await getStockAlerts();

  res.status(200).json({ success: true, code: 200, data });
};
