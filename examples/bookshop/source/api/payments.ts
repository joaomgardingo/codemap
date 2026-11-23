const MAX_ATTEMPTS = 3;

export async function chargeWithRetry(cardToken: string, cents: number) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const res = await fetch('https://pay.example.com/v1/charges', { method: 'POST', body: JSON.stringify({ source: cardToken, amount: cents }) });
    if (res.ok) return (await res.json()) as { id: string };
    if (res.status < 500) throw new Error(`card declined: ${res.status}`);
    await new Promise((r) => setTimeout(r, 2 ** attempt * 250));
  }
  throw new Error('payment provider unavailable');
}
