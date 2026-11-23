import express from 'express';
import { prisma } from './db.js';

export const app = express();

app.use(express.json());

// Used by the Docker healthcheck. Returns 503 when the database is unreachable.
app.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', database: 'up' });
  } catch {
    res.status(503).json({ status: 'error', database: 'down' });
  }
});
