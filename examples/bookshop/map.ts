import type { Area, MapConfig, ModelNode } from '../../src/types.ts';

/** Screen position by column and row on the isometric floor. */
const at = (col: number, row: number): [number, number] => [(row + col) / 2, (row - col) / 2];

const checkoutFile = 'shop/api/checkout.ts';
const paymentsFile = 'shop/api/payments.ts';

const orderRow = (status: string, paidAt: string | null) => ({
  title: 'orders',
  kind: 'table' as const,
  columns: ['id', 'email', 'total_cents', 'status', 'paid_at'],
  rows: [['7f3c…', 'reader@example.com', 4280, status, paidAt]],
  highlight: ['status', 'paid_at'],
});

const queue: ModelNode = {
  id: 'checkout.queue',
  kind: 'queue',
  at: at(3, 2),
  short: 'receipts queue',
  title: 'Receipts queue',
  plain: 'Holds one message per paid order until the worker sends its receipt.',
  anchor: { file: checkoutFile, find: "queue.publish('receipts'" },
  change: 'added',
  changeNote: 'Checkout no longer waits for the email. It drops a message here and answers the customer right away.',
};

const worker: ModelNode = {
  id: 'checkout.worker',
  kind: 'worker',
  at: at(6, 2),
  short: 'receipt worker',
  title: 'Receipt worker',
  plain: 'Reads the queue and emails each receipt.',
  tech: 'Subscribes with maxDeliveries: 5, so a message is tried at most five times.',
  anchor: { file: 'shop/worker/receipts.ts', find: "queue.subscribe('receipts'" },
  change: 'added',
  changeNote: 'New process. If the email service is down, the receipt waits in the queue instead of failing the checkout.',
};

const checkout: Area = {
  id: 'checkout',
  title: 'Checkout',
  blurb: 'Taking the money and sending the receipt.',
  nodes: [queue, worker],
  edges: [
    { from: 'api', to: 'checkout.queue', kind: 'tasks', change: 'added' },
    { from: 'checkout.queue', to: 'checkout.worker', kind: 'tasks', change: 'added' },
    { from: 'checkout.worker', to: 'mail', kind: 'request', change: 'added' },
  ],
  journeys: [
    {
      id: 'pay-before',
      title: 'A reader pays for their books',
      trigger: 'A click on Pay',
      version: 'before',
      pair: 'pay-after',
      steps: [
        { id: 'person', say: 'A reader has two books in the cart and presses Pay.' },
        {
          id: 'web',
          say: 'The cart page sends the cart id and the card token to the API.',
          code: { file: 'shop/web/CartPage.tsx', find: "fetch('/api/checkout'" },
          sample: { caption: 'One request per click.', output: { title: 'POST /api/checkout', kind: 'http', http: { method: 'POST', url: '/api/checkout', body: '{\n  "cartId": "c-91",\n  "card": "tok_visa"\n}' } }, code: { file: 'shop/web/CartPage.tsx', find: 'cartId: cart.id' } },
        },
        {
          id: 'api',
          say: 'The API writes the order as pending before it touches the money.',
          flows: [{ from: 'api', to: 'db', kind: 'data' }],
          code: { file: checkoutFile, find: "'pending']", at: 'base' },
          sample: { caption: 'A pending order exists even if the charge never happens.', output: orderRow('pending', null), code: { file: 'shop/db/schema.sql', find: 'CREATE TABLE orders', at: 'base' } },
        },
        {
          id: 'pay',
          say: 'It charges the card once. Any error from the provider fails the whole checkout.',
          tone: 'warn',
          flows: [{ from: 'api', to: 'pay', kind: 'req' }],
          code: { file: paymentsFile, find: 'if (!res.ok) throw', at: 'base' },
        },
        {
          id: 'mail',
          say: 'Then it sends the receipt itself, while the reader is still waiting for the page.',
          flows: [{ from: 'api', to: 'mail', kind: 'req' }],
          code: { file: checkoutFile, find: 'await mailer.send(', at: 'base' },
          sample: { caption: 'The receipt the reader gets.', output: { title: 'Receipt', kind: 'email', email: { to: 'reader@example.com', subject: 'Your receipt for order 7f3c…', body: '2 books, 42.80. Thanks for shopping with us.' } }, code: { file: checkoutFile, find: 'subject: `Your receipt', at: 'base' } },
        },
      ],
    },
    {
      id: 'pay-after',
      title: 'A reader pays for their books',
      trigger: 'A click on Pay',
      version: 'after',
      pair: 'pay-before',
      steps: [
        { id: 'person', say: 'A reader has two books in the cart and presses Pay.' },
        { id: 'web', say: 'The cart page sends the cart id and the card token to the API.', code: { file: 'shop/web/CartPage.tsx', find: "fetch('/api/checkout'" } },
        { id: 'api', say: 'The API writes the order as pending before it touches the money.', flows: [{ from: 'api', to: 'db', kind: 'data' }], code: { file: checkoutFile, find: "'pending']" } },
        {
          id: 'pay',
          say: 'It charges the card. A provider error is tried up to 3 times, with a longer wait each time. A declined card is not retried.',
          tone: 'good',
          flows: [{ from: 'api', to: 'pay', kind: 'req', fate: 'retry' }],
          code: { file: paymentsFile, find: 'const MAX_ATTEMPTS = 3;' },
          sample: {
            caption: 'A short outage no longer costs the sale.',
            input: { title: 'provider calls', kind: 'log', text: '12:00:01 WARN  charge attempt 1: 503\n12:00:02 WARN  charge attempt 2: 503\n12:00:03 INFO  charge attempt 3: 200 ch_8812' },
            output: orderRow('paid', '12:00:03'),
            code: { file: paymentsFile, find: 'if (res.status < 500) throw' },
          },
        },
        {
          id: 'checkout.queue',
          say: 'It drops a receipt message on the queue and answers the reader at once.',
          flows: [{ from: 'api', to: 'checkout.queue', kind: 'task' }],
          code: { file: checkoutFile, find: "queue.publish('receipts'" },
        },
        {
          id: 'checkout.worker',
          say: 'The receipt worker picks it up and sends the email in the background.',
          flows: [
            { from: 'checkout.queue', to: 'checkout.worker', kind: 'task' },
            { from: 'checkout.worker', to: 'mail', kind: 'req' },
          ],
          code: { file: 'shop/worker/receipts.ts', find: 'await mailer.send(' },
        },
      ],
    },
    {
      id: 'outage-before',
      title: 'The payment provider has a one-second blip',
      trigger: 'Provider returns 503 once',
      kind: 'problem',
      on: ['pay-before'],
      fix: 'outage-after',
      steps: [
        { id: 'pay', say: 'The provider answers 503 for one second.', tone: 'bad', state: { pay: 'down' }, flows: [{ from: 'api', to: 'pay', kind: 'req', fate: 'fail' }], code: { file: paymentsFile, find: 'if (!res.ok) throw', at: 'base' } },
        {
          id: 'api',
          say: 'Checkout throws. The order stays pending forever and the reader sees an error.',
          tone: 'bad',
          why: 'Nothing marks the order as failed, so it looks unpaid but open.',
          code: { file: checkoutFile, find: 'await charge(req.card', at: 'base' },
          sample: {
            caption: 'You would expect a failed order. You get a pending one.',
            expected: orderRow('failed', null),
            output: orderRow('pending', null),
            code: { file: 'shop/db/schema.sql', find: "status text NOT NULL", at: 'base' },
          },
        },
      ],
    },
    {
      id: 'outage-after',
      title: 'Retries ride out the blip',
      trigger: 'Provider returns 503 once',
      kind: 'fix',
      on: ['pay-after'],
      steps: [
        { id: 'pay', say: 'The first attempt gets a 503.', tone: 'warn', state: { pay: 'slow' }, flows: [{ from: 'api', to: 'pay', kind: 'req', fate: 'retry' }], code: { file: paymentsFile, find: 'await new Promise((r) => setTimeout(r, 2 ** attempt * 250));' } },
        { id: 'api', say: 'The second attempt goes through. The order is paid.', tone: 'good', state: { pay: 'ok' }, code: { file: checkoutFile, find: "SET status = 'paid'" } },
        { id: 'api', say: 'If all 3 attempts fail, the order is marked failed instead of hanging.', tone: 'good', code: { file: checkoutFile, find: "SET status = 'failed'" } },
      ],
    },
    {
      id: 'mail-down',
      title: 'The email service is down for an hour',
      trigger: 'Mail provider outage',
      kind: 'problem',
      version: 'after',
      on: ['pay-after'],
      steps: [
        { id: 'mail', say: 'Sending fails. Checkout does not care: the reader already has their confirmation page.', tone: 'good', state: { mail: 'down' }, flows: [{ from: 'checkout.worker', to: 'mail', kind: 'req', fate: 'fail' }] , code: { file: 'shop/worker/receipts.ts', find: 'await mailer.send(' } },
        {
          id: 'checkout.queue',
          say: 'The message is delivered again, up to 5 times. After that it is dropped and the receipt never arrives.',
          tone: 'bad',
          why: 'There is no dead-letter queue, so nobody learns which receipts were lost.',
          flows: [{ from: 'checkout.queue', to: 'checkout.worker', kind: 'task', fate: 'drop' }],
          badges: { 'checkout.queue': { text: '5 tries, then gone', tone: 'bad' } },
          code: { file: 'shop/worker/receipts.ts', find: 'maxDeliveries: 5' },
        },
      ],
    },
  ],
  scenes: [
    {
      id: 'checkout-receipts',
      level: 'pipeline',
      title: 'From paid order to inbox',
      subtitle: 'The receipt path this change adds.',
      nodes: [
        { id: 'row', kind: 'sqldb', at: [0, 0], short: 'paid order', title: 'orders row', plain: 'The order, now marked paid.', anchor: { file: checkoutFile, find: "SET status = 'paid'" } },
        { ...queue, id: 'q', at: [2, 0] },
        { ...worker, id: 'w', at: [4, 0] },
        { id: 'inbox', kind: 'external', at: [4, -2], short: 'inbox', title: 'Reader inbox', plain: 'Where the receipt lands.', change: 'changed', changeNote: 'The receipt now arrives a few seconds after the confirmation page, not before it.' },
      ],
      edges: [
        { from: 'row', to: 'q', kind: 'tasks', change: 'added' },
        { from: 'q', to: 'w', kind: 'tasks', change: 'added' },
        { from: 'w', to: 'inbox', kind: 'request', change: 'added' },
      ],
      journeys: [
        {
          id: 'receipt',
          title: 'A receipt goes out',
          trigger: 'An order is paid',
          version: 'after',
          steps: [
            { id: 'row', say: 'The order is paid.' },
            { id: 'q', say: 'One message per order waits in the queue.', flows: [{ from: 'row', to: 'q', kind: 'task' }] },
            { id: 'w', say: 'The worker takes it.', flows: [{ from: 'q', to: 'w', kind: 'task' }] },
            { id: 'inbox', say: 'The reader gets the email.', flows: [{ from: 'w', to: 'inbox', kind: 'req' }] },
          ],
        },
      ],
    },
  ],
};

export default {
  title: 'Bookshop',
  sources: { shop: { path: './source', base: { path: './source-before' } } },
  change: {
    title: 'Retry payments and send receipts from a queue',
    summary: 'Checkout survives short payment outages, and a slow email service no longer slows down paying.',
  },
  system: {
    id: 'system',
    title: 'The bookshop',
    subtitle: 'A web shop, its API, and the services it calls.',
    nodes: [
      { id: 'person', kind: 'person', at: at(-6, 2), short: 'reader', title: 'A reader', plain: 'Someone buying books.' },
      { id: 'web', kind: 'app', at: at(-3, 2), short: 'shop', title: 'Shop web app', plain: 'The pages readers use.', anchor: { file: 'shop/web/CartPage.tsx', find: 'export function CartPage' } },
      { id: 'api', kind: 'server', at: at(0, 2), short: 'API', title: 'Shop API', plain: 'Takes the order and the money.', anchor: { file: checkoutFile, find: 'export async function checkout(' }, change: 'changed', changeNote: 'Retries the charge, marks failed orders, and hands the receipt to a queue.', dive: 'checkout-receipts' },
      { id: 'db', kind: 'sqldb', at: at(0, 6), short: 'orders', title: 'Orders database', plain: 'One row per order with its status.', anchor: { file: 'shop/db/schema.sql', find: 'CREATE TABLE orders' } },
      { id: 'pay', kind: 'external', at: at(0, -2), short: 'payments', title: 'Payment provider', plain: 'Charges the card.', anchor: { file: paymentsFile, find: 'https://pay.example.com/v1/charges' } },
      { id: 'mail', kind: 'external', at: at(6, -2), short: 'email', title: 'Email service', plain: 'Delivers receipts.' },
    ],
    edges: [
      { from: 'person', to: 'web', kind: 'request' },
      { from: 'web', to: 'api', kind: 'request' },
      { from: 'api', to: 'db', kind: 'data' },
      { from: 'api', to: 'pay', kind: 'request', change: 'changed' },
      { from: 'api', to: 'mail', kind: 'request', change: 'removed' },
    ],
    journeys: [],
  },
  areas: [checkout],
} satisfies MapConfig;
