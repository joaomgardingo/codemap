export async function charge(cardToken: string, cents: number) {
  const res = await fetch('https://pay.example.com/v1/charges', { method: 'POST', body: JSON.stringify({ source: cardToken, amount: cents }) });
  if (!res.ok) throw new Error(`charge failed: ${res.status}`);
  return (await res.json()) as { id: string };
}
