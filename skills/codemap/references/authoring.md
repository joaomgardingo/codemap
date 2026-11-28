# Writing a map

A map file default-exports a `MapConfig` (`src/types.ts`). `examples/bookshop/map.ts` is the reference for tone and shape.

```ts
import type { MapConfig } from '../../src/types.ts';
const at = (col: number, row: number): [number, number] => [(row + col) / 2, (row - col) / 2];

export default {
  title: 'Shop',
  sources: { api: { path: '../../../shop-api', ref: 'origin/main' } },
  system: { id: 'system', title: 'The shop', subtitle: '…', nodes: [...], edges: [...], journeys: [] },
  areas: [...],
} satisfies MapConfig;
```

## Sources and anchors

- `sources` names each repository or folder. `path` is relative to the map folder. `ref` reads that git ref through `git archive`, never the checkout, so a stale branch cannot leak in. Leave `ref` out to read files as they are on disk (`--working-tree` does that for every source).
- An anchor's `file` starts with the source name: `api/src/orders.ts`. `find` is an exact substring that appears **once** in that file; check with `grep -cF '<find>' <file>`. Pick a line that states the fact: the constant, the `throw`, the SQL, the registration, the schema line.
- `at: 'base'` reads the anchor from the source's `base` (PR mode).

## Floors and areas

- **System floor** (`system`): every block a journey on the top floor uses. `at(col, row)` places blocks; keep neighbours about 3 columns apart. People and clients on the left, stores at the bottom, outside services on the right.
- **Areas** group journeys by what they do for the user. Each area has `id`, `title`, a one-sentence `blurb`, its `journeys`, extra `nodes` (ids start with `<area id>.`, mark `hidden: true` when only some journeys need them and `show` them on the first beat that does), extra `edges`, and deeper `scenes`.
- **Deeper maps** (`scenes` in an area, `level: 'pipeline'`, id starts with `<area id>-`): one path through one part of the system, 6 to 12 blocks, `at: [u, v]` with about 2 units between neighbours. A system block reaches one with `dive: '<scene id>'`.

## Blocks

`{ id, kind, at, short, title, plain, tech?, facts?, anchor?, sample?, size?, hidden?, dive? }`. `short` is the canvas label (one or two words), `title` the panel heading, `plain` one or two sentences anyone understands, `facts` the non-obvious truths worth knowing.

Kinds, by group. Pick by what the thing is; use `external` only when nothing below fits. An unknown kind fails the check.

People and apps
- `person`: a human who starts or receives something.
- `client`: a program that calls you, such as a partner app, an SDK or an AI agent.
- `app`: your web app as a whole product.
- `browser`: one web page or screen in a browser.
- `mobile`: a phone app.
- `terminal`: a command line tool or script someone runs.

Compute
- `server`: a long-running service or API.
- `worker`: a background process that takes jobs from a queue.
- `fn`: a serverless function or a single handler.
- `gateway`: an API gateway, load balancer or reverse proxy.

Flow
- `orchestrator`: the engine that runs workflows, such as Temporal, Airflow or a cron runner.
- `workflow`: one workflow, a chain of steps.
- `activity`: one step inside a workflow.
- `transform`: a step that reshapes or filters data.
- `scheduler`: a schedule or cron trigger.

Messages and notifications
- `queue`: a message queue, such as SQS, RabbitMQ or a jobs table.
- `stream`: an event stream or log, such as Kafka or Kinesis.
- `email`: an email sending service, such as SendGrid or SES.
- `sms`: a text message service, such as Twilio.
- `push`: mobile or browser push notifications.

Data
- `sqldb`: a SQL database, such as Postgres or MySQL.
- `table`: one table inside a database.
- `keytable`: a key-value table, such as DynamoDB.
- `docstore`: a document store, such as MongoDB or Firestore.
- `cache`: a cache, such as Redis or Memcached.
- `bucket`: file storage, such as S3.
- `search`: a search index, such as Elasticsearch or Algolia.
- `warehouse`: a data warehouse, such as BigQuery or Snowflake.
- `analytics`: product analytics or reports.

Money and identity
- `payments`: a payment provider, such as Stripe.
- `invoice`: invoices, billing or subscriptions.
- `auth`: your own sign-in or permission check.
- `identity`: an outside identity provider, such as Auth0, Okta or Google sign-in.
- `vault`: a secrets store, such as Vault or a cloud secrets manager.

Outside services and infra
- `external`: any other outside service or API, such as Slack.
- `cloud`: a cloud platform as a whole.
- `ai`: an AI model or service, such as an LLM API.
- `cdn`: a CDN or edge network.
- `dns`: DNS or domain routing.
- `monitor`: logs, metrics, alerts or error tracking.
- `flags`: feature flags or remote config.
- `maps`: maps, geocoding or location.
- `parcel`: shipping or delivery tracking.
- `calendar`: calendars and bookings.

## Journeys and cases

- A **path** (no `kind`): something a person, client, schedule or event starts, followed hop by hop. Starts with the human behind it when there is one.
- A **case** (`kind: 'problem' | 'fix'`, `on: ['<path id>']`): what goes wrong on that path, or how the code already handles it. A problem whose handling exists sets `fix: '<case id>'`.
- **Beats** (`steps`): `id` (block in focus), `say` (one or two short sentences, shown large), `why?`, `code?` (anchor), `tone?` (`good` | `bad` | `warn` | `info`), `state?` (`busy` | `slow` | `fail` | `down`, `ok` clears), `badges?`, `flows?` (`{ from, to, kind: 'data'|'req'|'res'|'task'|'cfg', fate: 'ok'|'fail'|'held'|'retry'|'drop', rate }`), `crowd?` (`{ person: 5 }`), `hud?` (live numbers), `show?`/`hide?`, `sample?`. Effects build on earlier beats. A beat without `flows` animates one packet from the previous beat's block.
- Numbers in a sentence are things on the canvas: five people is `crowd: { person: 5 }`, ten saves is a flow with `rate` and a `hud` counter, two failures are two blocks in `fail`.

## Samples

A sample shows what goes in and what comes out at a step: `{ caption, input?, output?, expected?, code }`.

- **Names are facts, values are examples.** Column names, fields, table names, SQL shape and JSON keys come from code, and `code` anchors where that shape is defined. Values are small and plausible (2 to 4 rows, 3 to 6 columns that show the change). The app labels them as examples.
- Frame kinds: `table` (columns, rows, `highlight` the changed columns), `sql`, `json`, `text`, `log` (one line per line, levels coloured), `http` (`{ method, url, status, headers, body }`), `chat` (`messages: [{ from, text }]`), `email` (`{ from, to, subject, body }`), `chart` (`series: [{ label, value }]`, `unit`), `files` (`[{ name, size, note }]`). Pick the most human kind that fits; mix kinds so a journey reads like a story.
- Text the product writes (subjects, error messages, templates) is quoted from code. What a person types is an example.
- **Counterexample**: `expected` beside `output` shows "What you would expect" next to "What actually happens". Use it on problem cases; both sides are grounded in code.
- Put samples where data changes shape: conversions, joins, filters, queries, exports, messages. Skip bookkeeping steps.
