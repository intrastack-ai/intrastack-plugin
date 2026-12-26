---
name: intrastack-app
description: >-
  Scaffold and structure Intrastack apps for deploy.
  Use when creating an internal app, adding intrastack.config.json, preparing
  a runtime, database, and assets bundle, designing data access, polling,
  storage, or other usage and cost, or when the user mentions Intrastack,
  intrastack deploy, or deploying to Intrastack.
---

## Intrastack plugin execution

Before running CLI commands, follow the sibling [setup skill](../intrastack-setup/SKILL.md).
If `intrastack` is on PATH, run it directly. Otherwise invoke every Intrastack command
through that skill's absolute `scripts/intrastack.mjs` path using Node. For example, translate
`intrastack deploy` below into `node "<setup-skill-directory>/scripts/intrastack.mjs" deploy`.
The helper installs `@intrastack/cli` with npm when no intrastack command exists.
Use `init <slug> --skip-skill` because this plugin supplies the app skill.
Company style generated at `.cursor/skills/intrastack-app/COMPANY_STYLE.md`
also applies. For existing apps, preserve their project-specific instructions.
This plugin does not install an admin MCP server; references below to MCP
administration describe optional platform capabilities, not tools supplied by
this plugin. Direct users to their app's admin page for those settings when
no separately connected admin MCP tool is available.


# Intrastack app

Build apps that deploy through Intrastack (`intrastack deploy`). Do not use third-party deploy tooling.

## App name and thumbnail

When building a new app for a user, give it a custom display name and a
custom square (1:1) thumbnail that reflects what the app does. Use any app
name or artwork the user provides. Set the top-level `name` in
`intrastack.config.json` before the first deploy and configure the image as
the [bundled app thumbnail](#bundled-app-thumbnail).

## Hard rules

1. **Runtime entry and packing**: `export default { async fetch(request, env, ctx) { ... } }` in plain `.mjs` / `.js`. The platform does not transpile TypeScript or follow the app import graph. A deploy zip contains only `mainModule`, the CLI-managed `.intrastack` runtime modules, generated `manifest.json`, configured migrations, and configured assets. If the app has application-owned sibling modules, bundle them into one ESM file at `mainModule` before deploy. Keep CLI-managed imports external and preserve Intrastack named exports. `intrastack dev` can resolve unbundled local files that will be absent in production. A static site omits `mainModule`; Intrastack generates the asset runtime and the project does not need a Worker.
2. **Config**: `intrastack.config.json` at the repo root. Paths (`mainModule`, `migrations`, `assets`) are relative to that file. See [templates/intrastack.config.json](templates/intrastack.config.json).
3. **Bindings**: `d1`, `r2`, `assets`, and opt-in `rooms` are supported in the manifest. Every deployed app receives dedicated `DB` and `STORAGE` bindings even if you omit them. Realtime rooms are off until you add `{ "type": "rooms", "name": "ROOMS" }`. Never put hosting account IDs, resource IDs, runtime names, class names, or bucket names in app config. Platform-injected bindings (`INTRASTACK_AI` or `INTRASTACK_AI_URL`, auth/control-plane secrets) are added by Intrastack on deploy. Gateway tokens stay on the Intrastack wrapper and are not visible to app `env`.
4. **Never ship in the zip**: secrets, `.env*`, or third-party deploy config (for example `wrangler.toml` / `wrangler.jsonc`) — Intrastack rejects them. The creator's AI vendor key lives in Intrastack Settings. Custom app API keys are **declared** in `intrastack.config.json` (`secrets[]` — name, description, required) and **set by an admin** at `/__intrastack/admin` after deploy. Values live on Intrastack hosting. Never invent, hardcode, or ask the user to paste a secret into source. Read them as `env.SECRET_NAME`. An admin's coding agent can set a declared secret with the `intrastack mcp` tool `set_secret`, taking the value from `.dev.vars` (`fromDevVars`), an environment variable (`fromEnv`), or a hidden prompt (`prompt`). Pass `value` only when the user pasted it into the chat themselves.
5. **Auth**: Apps require Intrastack sign-in by default (Google or emailed code, app JWT). Do not add a custom SSO layer, guest cookie, or device fingerprint. A creator can make an app public from the console access panel; that is not a code flag. Public guests reach your `fetch` handler with an empty user id. Inbound webhooks at `/__intrastack/webhooks/<name>` also have no user identity. Admin, MCP, and checkout stay members-only.
6. **Local preview**: `intrastack dev` (local Intrastack runtime; no third-party deploy config). Do not use third-party deploy tooling such as `wrangler dev` or `wrangler deploy`.
7. **Deploy**: `intrastack deploy` (run `intrastack login` first). After success, the live URL can take up to 30 seconds to serve the new version — wait before retrying or assuming the deploy failed.
8. **Built-in SDK**: Import helpers from `./.intrastack/sdk.mjs` (created by `intrastack init`, refreshed by `dev`/`deploy`). Never `npm install @intrastack/sdk` — Intrastack does not install dependencies during deploy. A project may use its own package manager and build tool to produce `mainModule`, but all dependencies other than CLI-managed `.intrastack` modules must be bundled into that entry. The SDK is always available; creator AI works after the app owner configures a provider and the app is redeployed. Apps receive only app-scoped AI credentials; owner proxy credentials remain in the control plane.
9. **AI (`useAi`)**: The app owner configures provider + model + API key in Intrastack Settings. Apps call completions via the built-in SDK — never call OpenAI/Anthropic with a key from the app. Pass the incoming `request` so Intrastack can attribute usage to the signed-in user. Optional `tools` run in the app runtime (handlers are never sent to the proxy).
10. **Data writes (`createObject`)**: Reads may use `env.DB.prepare(...).all()` / `.first()`. Ordinary row writes use `createObject` / `updateObject` / `deleteObject` with a server-defined `access` policy and explicit `writableColumns`. Owner scope binds every write to the verified user id. They also write `audit_events`. Custom SQL, batches, and action-only logs still use `withAudit(env, request, meta, fn)`. Never call `.run()` or `.batch()` for app data writes outside those helpers.
11. **Inbound app MCP**: Every app exposes `POST /__intrastack/mcp` by default. Export `intrastackMcp = defineMcpTools([...])` for tools; omit or pass `[]` for an empty list. Admins can disable the endpoint from `/__intrastack/admin` without redeploying. Auth uses Intrastack sign-in (Google or emailed code).
12. **Inbound webhooks**: Export `intrastackWebhooks = defineWebhooks([...])`. Providers POST to `https://<app>/__intrastack/webhooks/<name>` with no signed-in user. Each declaration must name a declared secret; verify that provider's signature in the handler (use `hmacSha256Hex` / `timingSafeEqual`). Do not put webhooks on `/api/...` — production authenticates those routes. Admins can disable all webhooks from `/__intrastack/admin` without redeploying. Local `intrastack dev` skips login, so a handler that works locally can still fail in production if it is not on this reserved path.
13. **Events & automations**: Export `intrastackEvents = defineEvents([...])` and `intrastackAutomations = defineAutomations([...])`. Emit with `emitEvent(env, request, { eventName, payload, idempotencyKey })`. After that code is deployed, enable each instance the app should run with the admin MCP tool `create_automation` (`scope` `app` for a shared automation, including the trigger and config), then confirm with `list_automations`. People can still edit instances at `/__intrastack/admin#automations`. Handlers always run as the configuring user — use `runId` for idempotent side effects. Automations declare `scopes: ["personal" | "app"]` and allowed `triggers`/`events` in source. Prefer `sendNotification()` from a handler instead of hand-rolling SMS.
14. **Notifications (`defineNotifications` / `sendNotification`)**: Export `intrastackNotifications = defineNotifications([{ name, description, channels? }])`. `name` is a unique key. Omit `channels` to allow text, email, and push. Set `channels` to a subset of `"sms"`, `"email"`, and `"push"` when a notification must not use every avenue (for example `channels: ["push"]`). Apps call `sendNotification(env, request, { name, recipientEmail, title?, body, idempotencyKey? })` — never pass a phone number or a channel. Members choose which allowed channels they want, including per notification. App Settings lists each name, description, and supported channels at `/__intrastack/admin#notifications`; admins can disable a whole notification, not edit its channels.
15. **App style**: When [COMPANY_STYLE.md](COMPANY_STYLE.md) exists, read it before building UI and follow it as a hard rule. Prefer tokens from `./.intrastack/company-style.mjs` (`styleGuide`, `cssVars`, `cssText`) over inventing colors, fonts, radii, or spacing. The signed-in creator configures the look under Intrastack **Settings → App style**; refresh with `intrastack sync` / `dev` / `deploy`. If `COMPANY_STYLE.md` is absent, use a clean, accessible default aesthetic and do not invent a one-off brand system.
16. **Migrations**: numbered `.sql` files are append-only and applied once (`intrastack dev` and production deploy). Never edit or rename a file that may already have been applied; add `0004_add_status.sql`. `ALTER TABLE ... ADD COLUMN` belongs in a new file. Do not evolve schema in app startup.
17. **Object search (`searchObjects`)**: Searchable tables need `normalized_title` and `normalized_search_text` columns plus a numbered migration from `searchSchemaSql({ table })` (trigram FTS5 + triggers). Pass `search: { title, text }` on `createObject` / `updateObject` so the SDK fills those columns. Query with `searchObjects(env, request, { query, table, columns })` or a multi-type `types[]` fan-in. Do not create FTS tables in app startup.
18. **Realtime rooms (`connectRoom`)**: Opt in with `{ "type": "rooms", "name": "ROOMS" }` in `bindings`, then redeploy. Handle browser WebSocket upgrades on an app route (for example `GET /api/rooms/:id/ws`) by returning `connectRoom(env, request, roomId)`. Push server events with `broadcastRoom`, and read who is connected with `getRoomPresence`. Do not construct Durable Object classes, migrations, or namespace IDs. Static sites cannot opt in. WebSocket routes must be handled by the Worker, so keep them off the asset fallthrough (a path containing `/api/` or an `Upgrade: websocket` request).
19. **Usage and cost**: The owner's billing-period allowance is shared across every app they own. Read [Usage and cost](#usage-and-cost) before adding polling, cron, unindexed queries, per-keystroke writes, file storage, `useAi`, or `sendNotification`.

## Local API

`intrastack deploy` publishes the Worker. `intrastack dev` previews that Worker on your machine. A laptop process stays on the builder's computer, and the hosted Worker calls it through a private tunnel.

Declare the process in `intrastack.config.json`. This block is not deployed:

```json
"local": {
  "command": "node server.mjs",
  "port": 8080
}
```

`command` runs in the project directory. `port` is the loopback port Intrastack tunnels (`http://127.0.0.1:<port>`). Deploy the app, then run `intrastack connect`. That command starts `command`, opens the tunnel, and on the first connection deploys once so the hosted Worker receives the local API. Later runs reuse the connection. Keep the terminal open. Ctrl+C stops the local process and the tunnel; the deployed app keeps running.

From the Worker, call a path on that process:

```js
import { fetchLocalApi, LocalApiError } from "./.intrastack/sdk.mjs";

const response = await fetchLocalApi(env, "/health");
```

`fetchLocalApi` accepts an absolute path, not a URL. A missing connection throws `LocalApiError` with `local_api_not_configured`. A laptop that is asleep or disconnected throws `local_api_offline`. HTTP responses from the local process, including 4xx and 5xx, are returned as-is. The saved origin cannot be changed after the first connection.

`intrastack connect local --app <slug> http://127.0.0.1:<port>` tunnels a server that is already running. It does not start `local.command`.

## Python Workers

Add a `python` list to `intrastack.config.json`. `mainModule` stays for JavaScript and is optional when a Python worker declares routes.

```json
"python": [
  { "name": "analysis", "binding": "ANALYSIS", "main": "python/analysis/main.py", "routes": ["/api/analysis/*"] }
]
```

Python handlers live under `python/<name>/`. Put a `pyproject.toml` beside the entry file to vendor PyPI packages. Only pure Python packages and Pyodide builds such as numpy work. `intrastack init --python`, `intrastack dev`, and `intrastack deploy` download the packaging tools; do not install Python, uv, or Wrangler yourself.

```python
import numpy as np
from intrastack import Response, mcp_tool, create_object

@mcp_tool(name="forecast", description="Forecast sales", input_schema={"type": "object"})
async def forecast(args, ctx):
    return {"mean": float(np.mean(args["values"]))}

async def fetch(request, ctx):
    return Response.json({"user": ctx.user.email})
```

Python is reached by route, or from JavaScript with `env.ANALYSIS.fetch(request)`. The Python SDK mirrors the JavaScript helpers: `create_object`, `use_ai`, `emit_event`, `send_notification`, rooms, roles, metering, and local API. Declaration metadata must be inline literals. `use_ai` tools must be named module-level `@ai_tool` functions. `connect_room` returns a marker and JavaScript completes the WebSocket upgrade. When assets are configured, Python routes must be under `/api/`. Python workers receive only `DB` and `STORAGE`; declared secrets arrive on `ctx.secrets`.

## Existing static sites

For a site that already builds to HTML, CSS, JS, and Wasm (Trunk, Vite, Astro, and similar), run `intrastack init` in the project. It detects the build output and writes `intrastack.config.json` with an `assets` path. Then build the site the way you already do, and run `intrastack dev` / `intrastack deploy`.

Do not add a `worker.mjs`, post-process the build output, or edit subresource integrity hashes. Intrastack hosts the build directory as-is and sets JavaScript and Wasm MIME types without changing file bytes. Trunk's SHA-384 `integrity` attributes keep matching.

If init cannot tell which site you mean, it says detection was inconclusive and scaffolds a starter app instead. Use the starter only for a new Worker app.

## Layout

```text
my-app/
├── intrastack.config.json
├── worker.mjs                 # or dist/worker.mjs after build
├── .intrastack/
│   ├── sdk.mjs                # CLI-managed; do not edit
│   └── company-style.mjs      # present when app style is set
├── .cursor/skills/intrastack-app/
│   ├── SKILL.md
│   └── COMPANY_STYLE.md       # present when app style is set
├── migrations/
│   ├── 0001_init.sql
│   └── 0002_add_status.sql    # later schema changes: new files only
└── public/                    # only if using an assets binding
    └── index.html
```

Optional assets binding:

```json
"bindings": [
  { "type": "d1", "name": "DB" },
  { "type": "r2", "name": "STORAGE" },
  { "type": "assets", "name": "ASSETS" }
],
"assets": "public"
```

## Realtime rooms (`connectRoom` / `broadcastRoom` / `getRoomPresence`)

Rooms are opt-in. Add a `rooms` binding and redeploy (or restart `intrastack dev`):

```json
"bindings": [
  { "type": "d1", "name": "DB" },
  { "type": "r2", "name": "STORAGE" },
  { "type": "rooms", "name": "ROOMS" }
]
```

Each opted-in app gets its own Durable Object namespace. Room names are scoped to that app. Import the helpers from `./.intrastack/sdk.mjs`.

Accept a browser WebSocket on a Worker route. Paths under `/api/` are not served as static assets:

```js
import { connectRoom, broadcastRoom, getRoomPresence } from "./.intrastack/sdk.mjs";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const match = url.pathname.match(/^\/api\/rooms\/([^/]+)\/ws$/);
    if (match && request.method === "GET") {
      return connectRoom(env, request, decodeURIComponent(match[1]), {
        metadata: { page: url.searchParams.get("page") || "" },
      });
    }
    if (url.pathname === "/api/notes" && request.method === "POST") {
      const note = await request.json();
      await broadcastRoom(env, "notes", note, { event: "note.created", request });
      return Response.json({ ok: true });
    }
    if (url.pathname === "/api/rooms/notes/presence") {
      return Response.json(await getRoomPresence(env, "notes"));
    }
    return new Response("Not found", { status: 404 });
  },
};
```

`broadcastRoom` and `getRoomPresence` also work from inbound webhooks and automation handlers. Pass `request` to `broadcastRoom` when a signed-in user should be recorded as the sender. Omit it for a machine event (`sender` is null).

Browser client:

```js
const origin = location.origin.replace(/^http/, "ws");
const socket = new WebSocket(origin + "/api/rooms/notes/ws");
socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.type === "presence") {
    // message.members, message.joined, message.left, message.self
  } else if (message.type === "message") {
    // message.event, message.data, message.sender
  } else if (message.type === "broadcast") {
    // message.event, message.data, message.sender
  }
});
socket.addEventListener("open", () => {
  socket.send(JSON.stringify({ type: "ping" }));
  socket.send(JSON.stringify({ type: "message", event: "chat", data: { text: "hello" } }));
});
```

Wire format:

- `presence` — current `members`, plus `self` on connect, `joined` when someone connects, or `left` when someone disconnects. Send `{ "type": "presence", "metadata": { ... } }` to update your own metadata.
- `message` — a client event. The sender email and user id come from the signed-in session, not from the payload. `{ "type": "message", "event": "chat", "data": {}, "excludeSelf": true }` skips the sender.
- `broadcast` — a server event from `broadcastRoom`.
- `ping` / `pong` — `{ "type": "ping" }` receives `{ "type": "pong", "timestamp" }`.

## What deploy packs

`intrastack deploy` does not crawl imports or copy the project tree. The zip contains only:

- the single file configured as `mainModule`
- `.intrastack/sdk.mjs`
- `.intrastack/company-style.mjs` when present
- generated `manifest.json`
- `.sql` files from the configured migrations directory
- every file under the configured assets directory

An import such as `import "./lib/tools.mjs"` can work in `intrastack dev` because the local runtime reads the project tree, then fail after deploy with `No such module` because `lib/tools.mjs` was never packed.

For a multi-module app, use a local build tool such as esbuild to bundle all application-owned modules into one ESM entry at `mainModule`. Keep `./.intrastack/sdk.mjs` external (and `./.intrastack/company-style.mjs` when used), and preserve the default `fetch` export plus any named Intrastack exports: `intrastackMcp`, `intrastackWebhooks`, `intrastackEvents`, `intrastackAutomations`, `intrastackNotifications`, and `intrastackListResources`.

Prefer a root-level bundled entry such as `worker.mjs`, where `./.intrastack/sdk.mjs` remains the correct runtime import. If the output is `dist/worker.mjs`, its runtime import must resolve from that location (for example, `../.intrastack/sdk.mjs`); externalizing the original `./.intrastack/sdk.mjs` specifier would incorrectly point at `dist/.intrastack/sdk.mjs`.

## Metered actions

Wrap a server-side handler with the built-in SDK's `meter()` helper:

```js
import { meter } from "./.intrastack/sdk.mjs";

const exportPdf = meter(
  { key: "export_pdf", label: "PDF export", unit: "export" },
  generatePdf,
);
```

Use inline string literals for the key, label, and unit. Each key must be unique within the app. Keep the key stable when renaming an action.

Deploy with the updated CLI, then open **Pricing & access** from the app launcher in the Intrastack console. The CLI discovers `meter()` and `withAccess()` calls in the configured Worker entry, including calls in application code bundled into that entry.

The feature table shows rules for the ongoing free plan, trial, and paid offer. Publish the whole draft to apply its rules. During the beta, purchases are simulated: Buy and Upgrade in the paywall modal grant access without charging. Use **Usage** in the console to grant or revoke test Paid access. Plans bill monthly. Monthly allowances reset at midnight UTC on the first of each month; lifetime allowances never reset.

One-time purchases sell items, content, or feature access. Declare each item or content unlock in the Worker entry with an inline literal object so the CLI can discover it, the same way as `meter()`:

```ts
import { purchasable, listPricingEntitlements } from "./.intrastack/sdk.mjs";

purchasable({ key: "forest_skin", label: "Forest skin", kind: "item" }); // kind is "item" or "content"
```

After deploying, choose the declared item from the dropdown when adding a purchase in **Pricing & access**. Check `listPricingEntitlements()` for an entry whose `target` is the key to know whether the signed-in user owns it. Feature access purchases pick from the `meter()` features instead.

### Local sample pricing

Whenever you add `meter()` or `purchasable()`, also declare a realistic local catalog with `samplePricing()` in the Worker entry. Use an inline object whose plan and product names match the app (for example Coach / Studio for a coaching app). Plan id `free` is reserved; the free tier is `freeEnabled` plus each feature’s `free` allowance. Every meter key must appear in `features` and in each plan’s `rules`. Product targets must be declared `purchasable()` keys or meter keys (`kind: "feature"`). Plans bill monthly. Prefer `gateApp: false` so the app still loads and the paywall opens on a limit.

```ts
import { meter, purchasable, samplePricing } from "./.intrastack/sdk.mjs";

purchasable({ key: "forest_skin", label: "Forest skin", kind: "item" });

samplePricing({
  kind: "subscription",
  priceCents: 2000,
  period: "monthly",
  freeEnabled: true,
  freePeriod: "monthly",
  trial: { kind: "timed", days: 7 },
  gateApp: false,
  features: [{
    key: "coach_chat",
    label: "Coach chat",
    unit: "message",
    free: { limit: 3, window: "period" },
    trial: { limit: 20, window: "lifetime" },
    paid: { limit: 200, window: "period" },
    extra: { rateCents: 5, capCents: 500 },
    lifetimeLimit: null,
  }],
  plans: [{
    id: "coach",
    name: "Coach",
    priceCents: 2000,
    period: "monthly",
    carryFree: false,
    trialDays: 7,
    rules: {
      coach_chat: {
        allowance: { limit: 200, window: "period" },
        trialLimit: 20,
        extra: { rateCents: 5, capCents: 500 },
      },
    },
  }],
  products: [{
    id: "forest",
    name: "Forest skin",
    priceCents: 299,
    kind: "item",
    target: "forest_skin",
    expiryDays: null,
  }],
});
```

`intrastack dev` publishes that catalog locally and simulates purchases (nothing is charged). Open **My usage** at `/__intrastack/usage`. An invalid or missing `samplePricing()` falls back to a generic Free / Pay as you go / Plus catalog and the CLI prints why. Production Pricing & access ignores `samplePricing()`; publish real offers from the console after deploy.

Intrastack adds a hosted paywall modal to every page. Do not build your own limit or upgrade messaging:

- When a request is rejected for a limit or missing access (the response has an `x-intrastack-paywall` header, status 429 or 403), the modal opens automatically. It shows the right message for the customer's plan, with Upgrade, Buy, or trial buttons when they apply. Your code still receives the original response.
- When the visitor is signed out, that modal shows **Sign in** instead of Upgrade, Buy, or a trial. Sign in returns to the page where it was clicked, then the modal reopens with the offers.
- To sell a one-time purchase, add `data-intrastack-buy="<productId>"` to any element, or call `openPaywall({ product: "<productId>" })` from `./.intrastack/sdk.mjs` in browser code.
- To add your own Sign in control, add `data-intrastack-login` to any element, or call `openLogin()` from `./.intrastack/sdk.mjs`. Do not build a second login form.
- After a purchase, listen for `window.addEventListener("intrastack:access-changed", ...)` rather than asking users to reload.
- The modal only sees `fetch` and `XMLHttpRequest` responses. For WebSockets or EventSource, call `openPaywall()` yourself.

Signed-in users can open **My usage** at `/__intrastack/usage` to see their balance and start an eligible trial. Timed trials start with the first included feature use. Apps can read the same signed-in user's balances and reset dates from `/__intrastack/usage?format=json`.

Always await a wrapped handler. Each successful invocation in a hosted signed-in request uses one unit. A thrown error or an HTTP error response releases its reservation. A blocked response includes `usage.remaining`, `usage.resetAt`, and a link to My usage. Use the optional third argument `{ operationId: (request) => request.headers.get("Idempotency-Key") ?? undefined }` with published pricing to reject duplicate operations before running the handler. Use the same ID when retrying an operation, and keep it distinct from IDs for other operations.

### Public guests

Do not add a `guest` field to `meter()`. The CLI only discovers `key`, `label`, and `unit`. Who may call an action without an account is a per-feature choice in **Pricing & access**, published with the offer:

- **Must sign in** (default). A guest who hits the action gets the paywall and is asked to sign in. Nothing is consumed. After sign-in the browser returns to the page where they clicked, with their Intrastack account attached.
- **Free allowance.** Guests spend that feature’s free allowance only.
- **Free allowance and trial.** Guests spend the free allowance, then one trial. Paid units and extra charges still require an account.

`samplePricing()` may set `guestAccess` to `"signed_in"`, `"free"`, or `"free_and_trial"` on a feature. Omit it to keep signed-in only. `intrastack dev` honors that local catalog. By default every local request is signed in as `INTRASTACK_DEV_ACTOR` (default `dev@example.com`). Restart `intrastack dev` with `INTRASTACK_DEV_GUEST=1` to exercise the guest path, and restart without that variable to return to the signed-in user. The Sign in button does not switch modes locally. Production ignores `samplePricing()`; the creator publishes the same choice in the console. Making the app public is also a console action (access panel, with a warning). It stays members-only until the next deploy.

Intrastack already limits guest abuse on every deploy. Do not reimplement it with cookies, IP checks, or a fingerprint:

- The allowance follows the computer, not the browser cookie. Incognito and a VPN in the same browser share it. Another browser on that computer may count as a second device.
- One network can carry about 3 computers. The next guest must sign in.
- A guest trial is once per computer. A new cookie does not reset it.
- These limits reduce abuse. They do not stop a farm of machines. Do not promise the creator otherwise, and do not build a second quota in app code.

When the app is public, a visitor who is not signed in loads pages and non-metered routes with empty `X-Intrastack-User-Id` and `X-Intrastack-User-Email`. Do not treat that empty id as one shared user. Personal rows, `useAi`, and anything billed to a person still need a `usr_…` id. A console session that can access the app is attached on the next page load. Otherwise send the visitor through Intrastack sign-in (`data-intrastack-login` or `openLogin()`). Do not build a second login form. `meter()` already opens the paywall when the feature is signed-in only.

## Migrations

Intrastack applies SQL in lexicographic order, once, keyed by filename in `_intrastack_migrations` (the local database and the app’s production database, both SQLite). `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` is fine defensive SQL; it is **not** the migration model. SQLite has no `ADD COLUMN IF NOT EXISTS`, so non-idempotent `ALTER TABLE` must run exactly once.

Rules:

- Zero-pad numeric prefixes (`0001_`, `0002_`, …) so order stays stable after `0009`.
- Never edit or rename a migration that may already have been applied. Add the next numbered file.
- Put `ALTER TABLE ... ADD COLUMN` in a new file. Do not fold it into `0001_init.sql` after first apply.
- Do not add columns in app startup as a substitute for migrations.
- Existing production databases that predate the ledger are baselined from the last deploy whose `apply_migrations` step succeeded; only files added after that run.

```sql
-- migrations/0002_add_status.sql
ALTER TABLE items ADD COLUMN status TEXT;
```

## App secrets (custom API keys)

Declare third-party credentials the app needs (Stripe, a partner API, a webhook secret). Intrastack never puts values in the bundle or in LLM context.

```json
"secrets": [
  {
    "name": "STRIPE_WEBHOOK_SECRET",
    "description": "Stripe webhook signing secret for POST /__intrastack/webhooks/stripe",
    "required": true
  }
]
```

Rules:

- `name` is an uppercase binding (`A-Z`, `0-9`, `_`). Do not use `INTRASTACK_*`, `TEAM_DOMAIN`, `POLICY_AUD`, `AUTH_ISSUER`, `AUTH_JWKS`, or `CONTROL_PLANE_URL`.
- `description` is what an admin sees on `/__intrastack/admin` so they know which key to paste.
- `required` defaults to `true`. Required secrets block normal app traffic until set; Admin still works after the first deploy.
- In production, admins set values on the app Admin page. They apply immediately to the deployed app.
- Locally, put the same names in gitignored `.dev.vars` (`STRIPE_WEBHOOK_SECRET=...`). `intrastack dev` fails with the missing names if a required secret is absent.

```js
export default {
  async fetch(request, env) {
    const stripeSecret = env.STRIPE_WEBHOOK_SECRET;
    // ...
  },
};
```

## Static assets + module scripts

Browsers reject `<script type="module">` when `Content-Type` is missing (`MIME type of ""`). Intrastack sets JS MIME from the file extension **only if you return the ASSETS response as-is**.

Allowed file extensions in the bundle are: `.js`, `.mjs`, `.ts`, `.sql`, `.json`, `.html`, `.css`, `.svg`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.woff`, `.woff2`, `.txt`, `.map`, and `.wasm`. This is a closed allow-list. PWA manifests must use a `.json` filename, not `.webmanifest`. `.wasm` is served as `application/wasm`. Each file may be up to 25 MiB.

1. Put built static files under the configured assets dir (`public/` by default), using only an allowed extension.
2. For non-API routes, fall through: `return env.ASSETS.fetch(request)` (see `examples/dev-assets-api`).
3. Never re-wrap assets (`new Response(await asset.text())` / `new Response(asset.body)`) unless you copy headers or set `Content-Type: text/javascript` yourself.
4. Keep API under `/api/` — in production the Intrastack wrapper serves all non-`/api/` traffic from ASSETS automatically; locally the app runtime always runs first, so omitting the fallthrough is a common cause of empty MIME on `/app.js`.
5. Before deploy, `curl -I` the module URL and confirm a JavaScript `Content-Type` (not empty / `text/html` / `text/plain`).

## App style

When the signed-in creator has set an app style, the CLI writes:

- `.cursor/skills/intrastack-app/COMPANY_STYLE.md` — agent-facing style rules
- `.intrastack/company-style.mjs` — runtime tokens + CSS (also included in deploy zips)

```js
import { styleGuide, cssText } from "./.intrastack/company-style.mjs";

export default {
  async fetch(request, env) {
    const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>My app</title>
    <style>${cssText}</style>
  </head>
  <body>
    <main class="brand-surface" style="padding: var(--brand-space)">
      ${styleGuide.logoUrl ? `<img src="${styleGuide.logoUrl}" alt="Logo" />` : ""}
      <h1>Welcome</h1>
      <button class="brand-button">Continue</button>
    </main>
  </body>
</html>`;
    return new Response(html, {
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  },
};
```

For static frontends, write `cssText` into `public/brand.css` (or inject the same custom properties) and keep using the token values from `styleGuide`.

## AI (`useAi`)

After the app owner configures AI in Intrastack Settings, deployed apps receive `env.INTRASTACK_AI` (an authed service binding to that user's AI proxy). Gateway tokens are not exposed to app code.

```js
import { useAi } from "./.intrastack/sdk.mjs";

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === "/api/summarize") {
      const { text } = await useAi(env, request, {
        prompt: "Summarize this ticket…",
        system: "You are an internal ops assistant.",
      });
      return Response.json({ text });
    }
    // ...
  },
};
```

For image input, pass base64-encoded images alongside the prompt. Use a vision-capable model in Settings (e.g. `gpt-4o-mini`, Claude Sonnet). Up to 4 images, each ≤ 4 MiB, mime types JPEG/PNG/WebP/GIF.

```js
const bytes = new Uint8Array(await file.arrayBuffer());
const data = btoa(String.fromCharCode(...bytes));

const { text } = await useAi(env, request, {
  prompt: "What is in this screenshot?",
  images: [{ mimeType: file.type, data }],
});
```

Pass `tools` so the model can call app functions. Handlers run in this app (they can use the app database). The creator AI proxy only receives names, descriptions, and JSON schemas — never the handler. `useAi` loops until the model returns a final text answer (default 8 tool rounds, max 16).

```js
const { text } = await useAi(env, request, {
  prompt: "What's on the roadmap this week?",
  system: "You are an internal ops assistant.",
  tools: [
    {
      name: "list_tickets",
      description: "List open tickets. Optional status filter.",
      inputSchema: {
        type: "object",
        properties: { status: { type: "string" } },
      },
      async handler(args, { env }) {
        const status = typeof args.status === "string" ? args.status : "open";
        return await env.DB.prepare(
          "select id, title from tickets where status = ?",
        )
          .bind(status)
          .all();
      },
    },
  ],
});
```

`useAi` requires an authenticated request (`X-Intrastack-User-Email` from native login, or `INTRASTACK_DEV_ACTOR` locally). Usage is logged per user and app in Intrastack Settings.

## Data writes (`createObject`)

Every app scaffold includes an `audit_events` table. Object helpers require an explicit access policy defined in server code; missing policies fail closed. Never spread a request body into helper options or accept `table`, `access`, or `writableColumns` from callers. Map allowed data fields individually.

For private rows, add an `owner_user_id TEXT NOT NULL` column in your app migration and use `scope: "owner"`. Creates set this column from the verified caller; updates and deletes include it in the SQL predicate. Callers cannot change it. Fields outside `writableColumns` are rejected. For intentionally shared records, explicitly choose `{ scope: "app", writableColumns: [...] }`; every signed-in app member can then write those fields, so enforce any narrower roles in the endpoint. Platform permission tables are blocked by the object helpers.

These policies protect helper writes. Reads, custom SQL in `withAudit`, storage handlers, and resource-assignment rules still require explicit authorization in every HTTP, MCP, and automation entry point. `withAudit` records an actor; it does not authorize arbitrary SQL.

```js
import {
  createObject,
  updateObject,
  deleteObject,
} from "./.intrastack/sdk.mjs";

const clientAccess = {
  scope: "owner",
  ownerColumn: "owner_user_id",
  writableColumns: ["name", "email", "company"],
};
const client = await createObject(env, request, {
  access: clientAccess,
  table: "clients",
  type: "client", // audit entity; defaults to table. Match dataAccess.resourceTypes[].type
  data: { name, email, company },
});

await updateObject(env, request, {
  access: clientAccess,
  table: "clients",
  type: "client",
  id: client.id,
  data: { name: nextName },
});

await deleteObject(env, request, {
  access: clientAccess,
  table: "clients",
  type: "client",
  id: client.id,
});
```

`createObject` generates a UUID `id` when omitted. For INTEGER AUTOINCREMENT tables, pass `generateId: false`. `type` is the audit entity used by Item history — keep it in sync with `dataAccess.resourceTypes[].type`.

For custom SQL, batches, or action-only logs, wrap the mutation in `withAudit`:

```js
import { withAudit, getActorUser } from "./.intrastack/sdk.mjs";

const actor = getActorUser(request, env);
if (!actor.id) return new Response("Unauthorized", { status: 401 });
await withAudit(
  env,
  request,
  {
    action: "customer.merge",
    entity: "customer",
    entityId: String(customerId),
    details: { sourceId },
  },
  async (db) => {
    await db
      .prepare("UPDATE customers SET name = ? WHERE id = ? AND owner_user_id = ?")
      .bind(nextName, customerId, actor.id)
      .run();
  },
);
```

If `entityId` is omitted and the callback returns a row with `id`, the SDK records that id.

**Hard rule:** never call `.run()` or `.batch()` for app data writes outside `createObject` / `updateObject` / `deleteObject` / `withAudit`. Reads (`SELECT` via `.all()` / `.first()`) are fine on `env.DB` directly.

Admins can inspect an item's history from `/__intrastack/admin` (Item history). Search by display name or id from `intrastackListResources`. Object helpers snapshot `before` / `after` automatically; custom `withAudit` calls should pass them when possible. Action-only rows still appear with timestamps.

You can also query the app database directly: `SELECT * FROM audit_events WHERE entity = ? AND entity_id = ? ORDER BY created_at DESC LIMIT 100`.

Locally, set in `.dev.vars` (or the environment):

```bash
INTRASTACK_AI_API_KEY=sk-...
INTRASTACK_AI_PROVIDER=openai   # or anthropic
INTRASTACK_AI_MODEL_ID=gpt-4o-mini

# App secrets declared in intrastack.config.json (never commit)
# STRIPE_WEBHOOK_SECRET=whsec_...
```

`intrastack dev` then stubs `INTRASTACK_AI` so `useAi` works without the production proxy.

## Object search (`searchObjects`)

Use the built-in SDK for fuzzy search bars over app database tables. Each searchable type gets its own table, trigram FTS index (`{table}_fts`), and normalized columns maintained on write.

**1. Migration (new numbered file per table)**

Add columns on the base table, then paste SQL from the SDK:

```js
import { searchSchemaSql } from "./.intrastack/sdk.mjs";

// migrations/0003_clients_search.sql — copy output from:
console.log(searchSchemaSql({ table: "clients" }));
```

Required base-table columns:

```sql
normalized_title TEXT NOT NULL,
normalized_search_text TEXT NOT NULL
```

**2. Write-time normalization (`search` on create/update)**

```js
import { createObject } from "./.intrastack/sdk.mjs";

await createObject(env, request, {
  access: { scope: "owner", ownerColumn: "owner_user_id", writableColumns: ["name", "email", "company"] },
  table: "clients",
  type: "client",
  data: { name: body.name, email: body.email, company: body.company },
  search: {
    title: body.name,
    text: [body.name, body.email, body.company],
  },
});
```

FTS triggers keep `{table}_fts` in sync — do not write to the FTS table directly. For custom SQL writes, call `normalizeSearchText` yourself and still wrap the mutation in `withAudit`.

**3. Search API (single type or global fan-in)**

```js
import { searchObjects } from "./.intrastack/sdk.mjs";

// One table
const clients = await searchObjects(env, request, {
  query: url.searchParams.get("q") ?? "",
  table: "clients",
  columns: ["id", "name", "email"],
  resourceType: "client", // optional: filter via intrastack_resource_assignments
});

// Multiple types in one database batch (mixed results tagged with .type)
const hits = await searchObjects(env, request, {
  query: url.searchParams.get("q") ?? "",
  types: [
    { table: "clients", columns: ["id", "name"], resourceType: "client" },
    { table: "notes", columns: ["id", "title"] },
  ],
  limit: 20,
});
```

Wire `GET /api/search?q=` (or per-type routes) in your app. Empty `q` returns `[]`. Types without `resourceType` are unfiltered at the row level (the app is still login-protected).

**Hard rules:** never create FTS DDL in app startup; one migration per searchable table; pass `search` (or call `normalizeSearchText`) on every insert/update that changes searchable fields.

## Inbound app MCP (`defineMcpTools`)

Every deployed app serves Streamable HTTP MCP at `POST /__intrastack/mcp`. Auth is Intrastack native OAuth. Enabled by default; toggle from `/__intrastack/admin`. Browser SSO and OAuth-capable MCP clients share the same identity (`identity.id` and `identity.email`). ChatGPT callbacks are trusted by default; add other hosted client callback URIs once under Intrastack **Settings → MCP**.

```js
import { defineMcpTools } from "./.intrastack/sdk.mjs";

export const intrastackMcp = defineMcpTools([
  {
    name: "list_notes",
    description: "List notes visible to the caller",
    inputSchema: { type: "object", properties: {} },
    async handler(_args, { env, identity }) {
      // Enforce row-level rules with identity.email + intrastack_* tables
      const { results } = await env.DB.prepare(
        "SELECT id, title FROM notes WHERE owner_email = ? OR visibility = 'public'",
      )
        .bind(identity.email)
        .all();
      return results ?? [];
    },
  },
]);

export default {
  async fetch(request, env) { /* ... */ },
};
```

Handlers receive `{ env, request, ctx, identity }`. Return a string, plain object, or `{ content, isError?, structuredContent? }`. Locally, `intrastack dev` routes `/__intrastack/mcp` through a generated `.intrastack/dev-wrapper.mjs` with `INTRASTACK_DEV_ACTOR` (default `dev@example.com`). Do not hand-edit that wrapper — `intrastack dev` regenerates it on start and reload. If local `POST /__intrastack/mcp` `tools/call` fails with `Cannot reconstruct a Request with a used body` on an older CLI, upgrade Intrastack; to verify handler logic alone, call the tool handler with `{ env, identity }` or use production `/__intrastack/mcp`. After deploy, tools are indexed for this app.

## Inbound webhooks (`defineWebhooks`)

Third-party providers call `https://<app-host>/__intrastack/webhooks/<name>` with no signed-in user. Export a registry; declare the signing secret in `intrastack.config.json`; verify that provider's signature before mutating data. Do not serve webhooks from `/api/...` — production requires identity on those routes.

```js
import {
  defineWebhooks,
  hmacSha256Hex,
  timingSafeEqual,
  createObject,
} from "./.intrastack/sdk.mjs";

export const intrastackWebhooks = defineWebhooks([
  {
    name: "stripe",
    description: "Stripe payment events",
    secret: "STRIPE_WEBHOOK_SECRET",
    async handler({ request, env }) {
      const payload = await request.text();
      const signature = request.headers.get("stripe-signature") || "";
      const expected = await hmacSha256Hex(env.STRIPE_WEBHOOK_SECRET, payload);
      // Stripe signs a timestamped canonical string — follow Stripe's recipe,
      // then compare with timingSafeEqual. This hex digest is an HMAC helper,
      // not a drop-in Stripe verifier.
      if (!signature || !timingSafeEqual(signature, expected)) {
        return new Response("Invalid signature", { status: 400 });
      }
      const event = JSON.parse(payload);
      await createObject(env, request, {
        access: { scope: "app", writableColumns: ["id", "type"] },
        table: "stripe_events",
        type: "stripe_event",
        data: { id: event.id, type: event.type },
      });
      return new Response("ok");
    },
  },
]);
```

Handlers receive `{ env, request, ctx, webhook: { name } }` and must return a `Response`. `env` is the filtered app facade (no admin/internal tokens). Audited writes use machine actor `webhook:<name>`. `useAi` still requires a human user. Local `intrastack dev` does not enforce login, so test signatures the same way you will in production. Toggle the app-wide kill switch at `/__intrastack/admin#webhooks`.

## Scaffold

Prefer `intrastack init [app]` — it writes the config, a minimal app entry, the built-in SDK at `.intrastack/sdk.mjs`, a starter migration, and installs this skill under `.cursor/skills/intrastack-app/`. `intrastack dev` / `intrastack deploy` refresh the SDK automatically — never edit `.intrastack/sdk.mjs` by hand.

## Data access & permissions

Intrastack separates **who can open the app** (`/__intrastack/admin` allow-list) from **who can see which rows inside the app**. Row-level rules are enforced in your app with plain SQL against reserved synced tables plus the verified caller email.

**All granular permission facts are per-app.** Teams and resource assignments configured for App A never appear in App B's database and cannot affect App B's queries. Manage them only on that app's `/__intrastack/admin` page. App users are accepted members of that app.

### Verified caller identity

Every request to your `fetch` handler includes:

```http
X-Intrastack-User-Id: usr_…
X-Intrastack-User-Email: person@company.com
```

`X-Intrastack-User-Id` is the canonical principal. Email is mutable profile data and remains during migration. These headers are set by the Intrastack wrapper after authentication. Trust them — do not re-parse the assertion unless you have a special reason. On a public app they are empty for a guest. An empty id is not a person; see [Public guests](#public-guests).

```js
const email = request.headers.get("X-Intrastack-User-Email");
const userId = request.headers.get("X-Intrastack-User-Id");
```

### Synced platform tables (read-only)

On deploy and whenever this app's admin changes who can open the app, teams, or resource assignments, Intrastack syncs these tables into **this app's** database only. Treat them as **read-only** (do not migrate or write to them):

| Table | Columns | Meaning |
|-------|---------|---------|
| `intrastack_app_users` | `email`, `user_id`, `display_name`, `role` | People provisioned to open this app |
| `intrastack_teams` | `id`, `name` | This app's teams |
| `intrastack_team_members` | `team_id`, `email` | Team membership for this app |
| `intrastack_resource_assignments` | `id`, `resource_type`, `resource_id`, `resource_label`, `principal_type` (`user`\|`team`), `principal_id` | Who is assigned to which resource in this app |

`intrastack_app_users` lists accepted members of this app. Use the SDK helper instead of querying `/internal` APIs:

```js
import { listAppUsers } from "./.intrastack/sdk.mjs";

const users = await listAppUsers(env);
// [{ email, userId, displayName, role }]
```

`listAppUsers` returns `[]` in local `intrastack dev` until the table has been synced (first deploy, or after an allow-list change in production).

Configure teams and resource assignments on `/__intrastack/admin`. Resource assignment pickers appear when your app declares `dataAccess.resourceTypes`.

### Opt into resource-assignment UI

In `intrastack.config.json`:

```json
"dataAccess": {
  "resourceTypes": [
    { "type": "client", "label": "Client" }
  ]
}
```

Export a list function from your app module so the admin UI can populate resource pickers:

```js
export async function intrastackListResources(type, env) {
  if (type === "client") {
    const { results } = await env.DB.prepare(
      "SELECT id, name AS label FROM clients ORDER BY name",
    ).all();
    return results ?? [];
  }
  return [];
}

export default { async fetch(request, env, ctx) { /* ... */ } };
```

Without `intrastackListResources`, admins can still assign by typing a resource id manually.

## Events and automations

Apps can emit discoverable events and expose predefined automation handlers. Intrastack indexes them on deploy (like MCP tools). Declare the handlers in code. After that deploy, enable each instance the app should run with `create_automation` (`scope` `app` for a shared automation, including the trigger and config) and confirm with `list_automations`. People can still edit instances at `/__intrastack/admin#automations`. A handler that exists only in source cannot run until it is deployed. Notifications are declared separately with `defineNotifications` and listed at `/__intrastack/admin#notifications`.

```js
import {
  defineEvents,
  defineAutomations,
  defineNotifications,
  emitEvent,
  sendNotification,
  withAudit,
} from "./.intrastack/sdk.mjs";

export const intrastackEvents = defineEvents([
  {
    name: "onLeadCreation",
    description: "A lead was created",
    payloadSchema: {
      type: "object",
      properties: { leadId: { type: "string" } },
      required: ["leadId"],
    },
  },
]);

export const intrastackAutomations = defineAutomations([
  {
    name: "notify_new_lead",
    description: "React to a new lead (manual, cron, or event)",
    scopes: ["personal", "app"],
    triggers: ["manual", "cron", "event"],
    events: ["onLeadCreation"],
    // Prefer title/description on each property so /__intrastack/admin
    // can render a plain-language form instead of raw Config JSON.
    configSchema: {
      type: "object",
      properties: {
        channel: {
          type: "string",
          title: "Slack channel name",
          description: "Where notifications are posted, e.g. #sales",
        },
      },
      required: ["channel"],
    },
    async handler({ identity, trigger, config, runId, env, request }) {
      // Use runId for idempotent side effects — runs are at-least-once.
      await withAudit(
        env,
        request,
        {
          action: "automation.notify_new_lead",
          entity: "lead",
          entityId: String(trigger.payload?.leadId ?? runId),
          details: { channel: config.channel, runId },
        },
        async () => ({ ok: true }),
      );
      return { ok: true, actor: identity.email };
    },
  },
]);

export const intrastackNotifications = defineNotifications([
  {
    name: "lead_assigned",
    description: "When a lead is assigned to a teammate",
    channels: ["push", "email"],
  },
]);

// Inside a fetch handler after creating a lead:
await emitEvent(env, request, {
  eventName: "onLeadCreation",
  payload: { leadId },
  idempotencyKey: `lead:${leadId}:created`,
});

await sendNotification(env, request, {
  name: "lead_assigned",
  recipientEmail: "owner@example.com",
  title: "New lead",
  body: `Lead ${leadId} was created.`,
  idempotencyKey: `lead:${leadId}:notify-owner`,
});
```

**Hard rules:**
- Declare bounds in source (`scopes`, `triggers`, `events`). An instance only enables a declared handler. After deploy, create shared instances with `create_automation` instead of leaving that setup for the console.
- Both personal and app-level runs execute as the configuring user; never invent a service identity.
- Prefer `idempotencyKey` on emits and `runId` in handlers.
- Never hardcode phone numbers or channels in `sendNotification`. Restrict avenues with `channels` on `defineNotifications`.

### Worked SQL patterns

**1. Public vs private notes (owner column — no platform table needed)**

```sql
SELECT * FROM notes
WHERE visibility = 'public'
   OR owner_email = ?;  -- bind X-Intrastack-User-Email
```

**2. Client notes only for assigned account managers**

```sql
SELECT n.*
FROM notes n
WHERE EXISTS (
  SELECT 1
  FROM intrastack_resource_assignments a
  LEFT JOIN intrastack_team_members tm
    ON a.principal_type = 'team' AND tm.team_id = a.principal_id
  WHERE a.resource_type = 'client'
    AND a.resource_id = n.client_id
    AND (
      (a.principal_type = 'user' AND a.principal_id = ?)
      OR (a.principal_type = 'team' AND tm.email = ?)
    )
);
```

## Usage and cost

The app owner's billing-period allowance is shared by every app they own. The $10/month builder plan includes the base caps below. Crossing a limit stops the app with HTTP 402 until the owner adds another $10 (which adds one more block of included usage for the rest of that period) or usage falls back under the current allowance. Design for these base budgets:

- **Compute requests** (1 million): each app request, poll, webhook, cron, automation run, and WebSocket open.
- **Compute time** (30 million CPU-ms): CPU while app code runs. Waiting on SQL, object storage, or `fetch` does not count.
- **SQL rows read** (100 million): rows scanned, not rows returned. An unindexed filter can read the whole table to return one row. Index columns you filter on, and paginate instead of scanning.
- **SQL rows written** (500 thousand): the expensive database meter. Inserts, updates, and deletes count, and each indexed column writes an extra row. Write on submit, not on every keystroke.
- **SQL storage** (1 GB): current database size. Files and blobs belong in object storage, not D1.
- **Object storage** (10 GB): current size of `STORAGE`, shared across the owner's apps. Video and bulk uploads are what hit this cap.

Listing or rewriting objects on each view is a separate cost the usage screen does not show. Read objects by key.

`useAi` and `sendNotification` are metered separately from these six. Do not call them in a loop, on each keystroke, or from a cron that fans out to every member.

Keep polling and cron intervals coarse.

## Managing App Settings with an agent

`intrastack mcp` is a local stdio MCP server for coding agents. It is separate from the app's own MCP at `POST /__intrastack/mcp`. The app MCP exposes the tools you declare with `defineMcpTools`. This server changes the settings on `/__intrastack/admin` for an admin who has run `intrastack login`.

`intrastack init` writes `.cursor/mcp.json`. To add it to an existing app, run `intrastack mcp install`.

The agent can set secrets, turn MCP and webhooks on or off, edit metered actions, create and run automations, enable notifications, read item history, manage members, teams, and resource assignments, and troubleshoot the deployed app. It acts as the logged-in admin. Declare handlers with `defineAutomations`, deploy once, then call `create_automation` with `scope` set to `app` for each shared automation and check `list_automations`. Do not leave those for the user to create in the console. Apps deployed before this CLI need one `intrastack deploy` before the agent can reach them. If a tool says to redeploy, do that and retry.

Destructive tools require `confirm: true`. Ask the user before setting that flag. For `set_secret`, prefer `fromDevVars` or `fromEnv` so the value stays out of the transcript.

## Troubleshooting deployed apps

Use `intrastack mcp` when a deploy fails, a request errors, data looks wrong, or you need to see what production is doing. These tools are read-only and act as the logged-in admin. Pass `app` when the working directory has no `intrastack.config.json`.

Logs, the database, deployments, releases, usage, access, and audit events are read through Intrastack. They work even when the deployed Worker is crashing, and deployment history works before the first deploy succeeds.

- `get_logs` — runtime requests, exceptions, and `console` lines. `range` is `15m`, `1h`, `24h`, or `7d` (logs are kept 7 days). Filter with `q`, set `errorsOnly` for failures, and pass `cursor` to page.
- `list_deployments` — recent deploys with status, duration, and bundle hash. Then `get_deployment` with `jobId` for the step that failed and its error.
- `list_releases` — bundles that have been published.
- `get_db_schema` — production tables, indexes, views, triggers, and applied migration filenames.
- `query_db` — one read-only statement: `SELECT`, `EXPLAIN`, `WITH`, or a read-only `PRAGMA` such as `table_info`, `index_list`, or `foreign_key_list`. Use `params` for `?` placeholders and `maxRows` to cap the result (default 100, maximum 500). Writes are rejected.
- `get_app_usage` — invocations, CPU, SQL rows read and written, SQL and object storage, SMS, and email for `24h`, `7d`, or `30d`.
- `get_app_access` — who can open the app, visibility, and whether billing has suspended it.
- `list_audit_events` — control-plane audit trail for membership, secrets, deploys, and database inspection.

Object storage is read from the deployed Worker, so the app must already be deployed with the current CLI:

- `list_storage_objects` — keys and metadata in `STORAGE`. Optional `prefix`, `delimiter`, `limit`, and `cursor`.
- `get_storage_object` — metadata for one key. It does not return the object body.

If a storage tool reports an unknown view, redeploy with `intrastack deploy` and retry.

## Checklist before deploy

- [ ] `intrastack.config.json` present with the correct `app`
- [ ] `mainModule` exists and is ESM JavaScript
- [ ] All application-owned imports are bundled into `mainModule`; only CLI-managed `.intrastack` modules remain external
- [ ] The built entry preserves the default `fetch` export and every declared Intrastack named export
- [ ] Declared `migrations` / `assets` directories match the filesystem
- [ ] Every packed file uses an allowed extension (PWA manifest is `.json`, not `.webmanifest`)
- [ ] Schema changes are a new numbered `migrations/000N_….sql` file (do not rewrite applied files)
- [ ] No secrets or wrangler config in the tree that gets zipped
- [ ] Every custom credential the app reads from `env` is declared in `secrets[]` (name + description; no values)
- [ ] If using resource assignments: `dataAccess.resourceTypes` set and `intrastackListResources` exported
- [ ] Polling, cron, queries, writes, and object access fit the monthly budgets in Usage and cost
- [ ] Preview locally with `intrastack dev`
- [ ] Deploy via `intrastack deploy` (live URL can take up to 30 seconds to update)
- [ ] If the Worker calls a laptop process, set `local` and run `intrastack connect` after deploy

## Custom share previews

Every hosted app gets a public image and metadata for shared links. Give apps
recognizable artwork by adding `sharePreview` to `intrastack.config.json`:

```json
"sharePreview": {
  "title": "Santa’s Jukebox",
  "description": "Pick the soundtrack for your holiday party.",
  "color": "#156851",
  "image": "assets/share.png"
}
```

All fields are optional. The image path is within the deploy bundle: with
`"assets": "dist"`, put the example image at `dist/share.png`. Supply a PNG or
JPEG up to 5 MB; 1200 × 630 is recommended. Titles allow 100 characters and
descriptions 300. Use a six-digit hex color. Without a custom image, Intrastack
generates artwork from the app name, color, and PNG/JPEG thumbnail or initials.
These settings and artwork are public even when the app requires sign-in.
Use only public branding; never screenshot private data for this image.
Creators can also edit Share preview from the app’s console settings. Omitting
`sharePreview` on later deploys preserves those settings. A supplied section
updates text and color; supplying an image replaces the custom artwork.

## Bundled app thumbnail

Set the optional top-level `thumbnail` field in `intrastack.config.json` to
a bundle asset path, for example `"thumbnail": "assets/thumbnail.png"`. With
`"assets": "dist"`, place that file at `dist/thumbnail.png`. Use a square PNG,
JPEG, or WebP image up to 1 MB. Intrastack validates the file and automatically
sets the app’s console thumbnail when deployment is verified. A supplied
thumbnail replaces the current one on every deploy; omitting the field preserves
the existing console thumbnail. This is separate from `sharePreview.image`,
which is the larger artwork used for shared links. PNG/JPEG thumbnails also
appear in automatic public share artwork, so use public branding only.

## Custom roles and permissions

Declare the permissions your app understands with an inline `definePermissions()` call. Admins create roles from those permissions in Access & roles. Platform roles (owner, admin, deployer, viewer) stay separate.

```js
import { definePermissions, hasPermission, meter, requirePermission } from "./.intrastack/sdk.mjs";

definePermissions([
  { key: "edit_leads", label: "Edit leads" },
  { key: "export_leads", label: "Export leads" },
]);

export async function saveLead(request, env) {
  await requirePermission("edit_leads");
}

export const recordExport = meter(
  { key: "export", label: "Export", unit: "export", permission: "export_leads" },
  async function recordExport() {},
);
```

`hasPermission("edit_leads")` is the boolean check. A metered action with `permission` refuses before it consumes a unit. If a published plan grants a role that includes the permission, the refusal is a paywall the member can upgrade through. Otherwise it is a plain permission error.

Subscription plans can grant role keys, and a role can be marked unlimited for metered features from Pricing.

To click through a deployed app as a persona, use the CLI login:

```bash
intrastack session --role editor --plan pro --path /leads
```

`--no-roles` drops directly assigned custom roles. `--platform-role viewer` can only downgrade the platform role you already have. `--open` launches the one-time URL. Coding agents can call the `create_test_session` admin tool and open the returned `loginUrl`. The session lasts 30 minutes, shows a persona banner, and does not change the member's saved roles or subscription.
