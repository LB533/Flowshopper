import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from './logger.js';
import type {
  OrderConfirmedPayload,
  ServerToClientEvents,
  SocketData,
  StockUpdatedPayload,
  SyncRequiredPayload,
} from './realtime.types.js';
import { authenticateSocket } from './socket-auth.js';

type RealtimeSocket = Socket<
  Record<string, never>,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

const siteOrigin = new URL(env.SITE_ORIGIN).origin;

export const realtime = new Server<
  Record<string, never>,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>({
  cors: {
    origin: siteOrigin,
    credentials: true,
  },
  connectionStateRecovery: {
    maxDisconnectionDuration: 2 * 60 * 1000,
    skipMiddlewares: false,
  },
});

let initialized = false;

/**
 * Attaches Socket.IO to the HTTP server and registers its handlers.
 */
export function initializeRealtime(httpServer: HttpServer): void {
  if (initialized) return;

  realtime.attach(httpServer);
  initialized = true;

  registerAuthentication();
  registerConnectionHandler();
}

function registerAuthentication(): void {
  realtime.use((socket, next) => {
    void authenticateConnection(socket, next);
  });
}

async function authenticateConnection(
  socket: RealtimeSocket,
  next: (error?: Error) => void,
): Promise<void> {
  try {
    const origin = socket.handshake.headers.origin;

    if (origin && origin !== siteOrigin) {
      next(new Error('Origin not allowed'));
      return;
    }

    const identity = await authenticateSocket(socket);

    if (!identity) {
      next(new Error('Unauthorized'));
      return;
    }

    socket.data.identity = identity;
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
}

function registerConnectionHandler(): void {
  realtime.on('connection', (socket) => {
    void configureConnection(socket).catch((error: unknown) => {
      logger.error({ err: error }, 'Socket connection configuration failed');
      socket.disconnect(true);
    });
  });
}

async function configureConnection(socket: RealtimeSocket): Promise<void> {
  await joinAuthorizedRooms(socket);

  if (!socket.recovered) {
    socket.emit('state.sync.required', getSyncPayload(socket));
  }
}

async function joinAuthorizedRooms(socket: RealtimeSocket): Promise<void> {
  const { identity } = socket.data;

  if (identity.type === 'villager') {
    await socket.join(`villager:${identity.villagerId}`);
    return;
  }

  await socket.join(`backoffice:${identity.role}`);

  if (identity.role === 'ADMIN' || identity.role === 'STORE_MANAGER') {
    await socket.join('stock');
  }
}

function getSyncPayload(socket: RealtimeSocket): SyncRequiredPayload {
  const { identity } = socket.data;

  if (identity.type === 'villager') {
    return { scopes: ['orders'] };
  }

  if (identity.role === 'ADMIN' || identity.role === 'STORE_MANAGER') {
    return { scopes: ['stock'] };
  }

  return { scopes: ['backoffice-data'] };
}

/**
 * Publishes an order confirmation to the customer and authorized back-office roles.
 */
export function publishOrderConfirmed(
  payload: OrderConfirmedPayload,
  villagerId: string | null,
): void {
  if (villagerId) {
    realtime.to(`villager:${villagerId}`).emit('order.confirmed', payload);
  }

  realtime.to('backoffice:ADMIN').emit('order.confirmed', payload);
  realtime.to('backoffice:STORE_MANAGER').emit('order.confirmed', payload);
}

/**
 * Publishes stock changes to authorized back-office clients.
 */
export function publishStockUpdated(payload: StockUpdatedPayload): void {
  realtime.to('stock').emit('stock.updated', payload);
}
