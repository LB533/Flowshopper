import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import {
  deleteCartItem,
  emptyCart,
  putCartItem,
  redoUsualCart,
  showCart,
} from './cart.controller.js';

export const cartRouter = Router();

cartRouter.get('/', requireAuth, showCart);
cartRouter.delete('/', requireAuth, emptyCart);
cartRouter.put('/items/:productId', requireAuth, putCartItem);
cartRouter.delete('/items/:productId', requireAuth, deleteCartItem);
cartRouter.post('/usual', requireAuth, redoUsualCart);
