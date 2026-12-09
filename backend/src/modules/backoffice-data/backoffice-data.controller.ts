import type { RequestHandler } from 'express';
import { HttpError } from '../../lib/http-error.js';
import { customerSearchSchema, usageQuerySchema } from './backoffice-data.schemas.js';
import {
  getCustomerDetails,
  getDataFlowReport,
  getUsageReport,
  searchCustomers,
} from './backoffice-data.service.js';

/** Returns customers matching a pseudonym search. */
export const getCustomers: RequestHandler = async (req, res) => {
  const query = customerSearchSchema.parse(req.query);
  const data = await searchCustomers(query);

  res.status(200).json({
    success: true,
    code: 200,
    data,
  });
};

/** Returns a customer's purchases, preferences and consent history. */
export const getCustomer: RequestHandler = async (req, res) => {
  const pseudonym = req.params.pseudonym;

  if (typeof pseudonym !== 'string' || pseudonym.length === 0) {
    throw new HttpError(400, 'A valid customer pseudonym is required.');
  }

  const data = await getCustomerDetails(pseudonym);

  if (!data) {
    throw new HttpError(404, 'Customer not found.');
  }

  res.status(200).json({
    success: true,
    code: 200,
    data,
  });
};

/** Returns site usage for real or simulated sessions. */
export const getUsage: RequestHandler = async (req, res) => {
  const query = usageQuerySchema.parse(req.query);
  const data = await getUsageReport(query.simulated === 'true');

  res.status(200).json({
    success: true,
    code: 200,
    data,
  });
};

/** Returns the data flow to the AI, for real or simulated traffic. */
export const getDataFlow: RequestHandler = async (req, res) => {
  const query = usageQuerySchema.parse(req.query);
  const data = await getDataFlowReport(query.simulated === 'true');

  res.status(200).json({
    success: true,
    code: 200,
    data,
  });
};
