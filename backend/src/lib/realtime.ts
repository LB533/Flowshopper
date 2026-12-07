import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { env } from '../config/env.js';
import type {
  OrderConfirmedPayload,
  ServerToClientEvents,
  SocketData,
  StockUpdatedPayload,
  SyncRequiredPayload,
} from './realtime.types.js';
import { authenticateSocket } from './socket-auth.js';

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

/** Attaches Socket.IO to the application's HTTP server. */
export function initializeRealtime(httpServer: HttpServer): void {
  if (initialized) return;

  realtime.attach(httpServer);
  initialized = true;

  realtime.use(async (socket, next) => {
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
  });

  realtime.on('connection', (socket) => {
    const { identity } = socket.data;

    if (identity.type === 'villager') {
      socket.join(`villager:${identity.villagerId}`);
    } else {
      socket.join(`backoffice:${identity.role}`);

      if (identity.role === 'ADMIN' || identity.role === 'STORE_MANAGER') {
        socket.join('stock');
      }
    }

    if (!socket.recovered) {
      const payload: SyncRequiredPayload = {
        scopes:
          identity.type === 'villager'
            ? ['orders']
            : identity.role === 'ADMIN' || identity.role === 'STORE_MANAGER'
              ? ['stock']
              : ['backoffice-data'],
      };

      socket.emit('state.sync.required', payload);
    }
  });
}

/** Publishes a confirmed order to its customer and operational back-office rooms. */
export function publishOrderConfirmed(payload: OrderConfirmedPayload, villagerId: string | null): void {
  if (villagerId) {
    realtime.to(`villager:${villagerId}`).emit('order.confirmed', payload);
  }

  realtime.to('backoffice:ADMIN').emit('order.confirmed', payload);
  realtime.to('backoffice:STORE_MANAGER').emit('order.confirmed', payload);
}

/** Publishes committed stock changes to authorized stock-room members. */
export function publishStockUpdated(payload: StockUpdatedPayload): void {
  realtime.to('stock').emit('stock.updated', payload);
}