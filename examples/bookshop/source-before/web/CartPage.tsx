export function CartPage({ cart }: { cart: Cart }) {
  const pay = () => fetch('/api/checkout', { method: 'POST', body: JSON.stringify({ cartId: cart.id, card: cart.cardToken }) });
  return <button onClick={pay}>Pay {cart.total}</button>;
}
