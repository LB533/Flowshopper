import type { RequestHandler, Response } from 'express';
import { HttpError } from '../../lib/http-error.js';
import { currentAccount } from '../../middlewares/auth.js';
import { cartItemSchema, cartProductParamsSchema } from './cart.schemas.js';
import { clearCart, getCart, removeCartItem, setCartItem } from './cart.service.js';

/** The logged-in villager's id; Nook's team accounts have no cart. */
function villagerIdOf(res: Response): string {
  const { villagerId } = currentAccount(res);
  if (!villagerId) throw new HttpError(403, 'Only villagers have a cart');
  return villagerId;
}

/** GET /cart: the villager's cart. */
export const showCart: RequestHandler = async (_req, res) => {
  const data = await getCart(villagerIdOf(res));
  res.status(200).json({ success: true, code: 200, data });
};

/** PUT /cart/items/:productId: sets how many of a product the cart holds. */
export const putCartItem: RequestHandler = async (req, res) => {
  const { productId } = cartProductParamsSchema.parse(req.params);
  const data = await setCartItem(villagerIdOf(res), productId, cartItemSchema.parse(req.body));
  res.status(200).json({ success: true, code: 200, data });
};

/** DELETE /cart/items/:productId: takes a product out of the cart. */
export const deleteCartItem: RequestHandler = async (req, res) => {
  const { productId } = cartProductParamsSchema.parse(req.params);
  const data = await removeCartItem(villagerIdOf(res), productId);
  res.status(200).json({ success: true, code: 200, data });
};

/** DELETE /cart: empties the cart. */
export const emptyCart: RequestHandler = async (_req, res) => {
  const data = await clearCart(villagerIdOf(res));
  res.status(200).json({ success: true, code: 200, data });
};
