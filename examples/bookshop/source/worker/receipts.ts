import { db, mailer, queue } from '../api/infra';

queue.subscribe('receipts', { maxDeliveries: 5 }, async ({ orderId }: { orderId: string }) => {
  const order = await db.orders.get(orderId);
  await mailer.send({ to: order.email, subject: `Your receipt for order ${order.id}`, body: renderReceipt(order) });
});
