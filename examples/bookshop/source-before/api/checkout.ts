import { charge } from './payments';
import { db, mailer } from './infra';

export async function checkout(req: { cartId: string; card: string }) {
  const cart = await db.carts.get(req.cartId);
  const order = await db.query('INSERT INTO orders (id, cart_id, email, total_cents, status) VALUES ($1, $2, $3, $4, $5)', [crypto.randomUUID(), cart.id, cart.email, cart.totalCents, 'pending']);
  await charge(req.card, cart.totalCents);
  await db.query("UPDATE orders SET status = 'paid', paid_at = now() WHERE id = $1", [order.id]);
  await mailer.send({ to: cart.email, subject: `Your receipt for order ${order.id}`, body: renderReceipt(cart) });
  return { orderId: order.id };
}
