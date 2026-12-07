export type SocketIdentity =
  | {
      type: 'villager';
      villagerId: string;
    }
  | {
      type: 'backoffice';
      role: 'ADMIN' | 'STORE_MANAGER' | 'DATA_STEWARD' | 'PRODUCT_ANALYST';
    };

export type StockUpdate = {
  productId: string;
  quantity: number;
  updatedAt: Date;
};

export type OrderConfirmedPayload = {
  orderId: string;
  status: 'CONFIRMED';
  confirmedAt: Date;
};

export type StockUpdatedPayload = {
  orderId: string;
  changes: StockUpdate[];
  occurredAt: Date;
};

export type SyncRequiredPayload = {
  scopes: Array<'orders' | 'stock' | 'backoffice-data'>;
};

export interface ServerToClientEvents {
  'order.confirmed': (payload: OrderConfirmedPayload) => void;
  'stock.updated': (payload: StockUpdatedPayload) => void;
  'state.sync.required': (payload: SyncRequiredPayload) => void;
}

export interface ClientToServerEvents {}

export interface InterServerEvents {}

export interface SocketData {
  identity: SocketIdentity;
}