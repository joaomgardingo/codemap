import { chargeWithRetry } from './payments';
import { db, queue } from './infra';

export async function checkout(req: { cartId: string; card: string }) {
  const cart = await db.carts.get(req.cartId);
  const order = await db.query('INSERT INTO orders (id, cart_id, email, total_cents, status) VALUES ($1, $2, $3, $4, $5)', [crypto.randomUUID(), cart.id, cart.email, cart.totalCents, 'pending']);
  try {
    await chargeWithRetry(req.card, cart.totalCents);
  } catch (err) {
    await db.query("UPDATE orders SET status = 'failed' WHERE id = $1", [order.id]);
    throw err;
  }
  await db.query("UPDATE orders SET status = 'paid', paid_at = now() WHERE id = $1", [order.id]);
  await queue.publish('receipts', { orderId: order.id });
  return { orderId: order.id };
}
