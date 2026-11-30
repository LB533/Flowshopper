import type { RequestHandler } from 'express';
import { currentVillagerId } from '../../middlewares/auth.js';
import { cartItemSchema, cartProductParamsSchema } from './cart.schemas.js';
import {
  clearCart,
  fillWithUsualCart,
  getCart,
  removeCartItem,
  setCartItem,
} from './cart.service.js';

/** GET /cart: the villager's cart. */
export const showCart: RequestHandler = async (_req, res) => {
  const data = await getCart(currentVillagerId(res));
  res.status(200).json({ success: true, code: 200, data });
};

/** PUT /cart/items/:productId: sets how many of a product the cart holds. */
export const putCartItem: RequestHandler = async (req, res) => {
  const { productId } = cartProductParamsSchema.parse(req.params);
  const data = await setCartItem(currentVillagerId(res), productId, cartItemSchema.parse(req.body));
  res.status(200).json({ success: true, code: 200, data });
};

/** DELETE /cart/items/:productId: takes a product out of the cart. */
export const deleteCartItem: RequestHandler = async (req, res) => {
  const { productId } = cartProductParamsSchema.parse(req.params);
  const data = await removeCartItem(currentVillagerId(res), productId);
  res.status(200).json({ success: true, code: 200, data });
};

/** DELETE /cart: empties the cart. */
export const emptyCart: RequestHandler = async (_req, res) => {
  const data = await clearCart(currentVillagerId(res));
  res.status(200).json({ success: true, code: 200, data });
};

/** POST /cart/usual: "redo my usual cart", only after the villager's click. */
export const redoUsualCart: RequestHandler = async (_req, res) => {
  const data = await fillWithUsualCart(currentVillagerId(res));
  res.status(200).json({ success: true, code: 200, data });
};
