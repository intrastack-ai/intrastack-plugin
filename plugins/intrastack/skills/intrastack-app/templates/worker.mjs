import {
  useAi,
  createObject,
  defineMcpTools,
  defineWebhooks,
  hmacSha256Hex,
  timingSafeEqual,
  defineEvents,
  defineAutomations,
  defineNotifications,
  emitEvent,
  sendNotification,
} from "./.intrastack/sdk.mjs";

/**
 * Inbound MCP tools for SSO-capable clients at POST /__intrastack/mcp.
 * Enabled by default; disable from /__intrastack/admin. Omit this export
 * (or pass []) for a valid empty tool list.
 */
export const intrastackMcp = defineMcpTools([
  {
    name: "hello",
    description: "Return a greeting for the signed-in caller",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Optional display name" },
      },
    },
    async handler(args, { identity }) {
      const name =
        typeof args.name === "string" && args.name.trim()
          ? args.name.trim()
          : identity.email;
      return { message: `Hello, ${name}` };
    },
  },
]);

/**
 * Inbound HTTPS webhooks at POST /__intrastack/webhooks/<name>.
 * No signed-in user. Verify the provider signature in the handler.
 * Enabled by default; disable from /__intrastack/admin.
 *
 * export const intrastackWebhooks = defineWebhooks([
 *   {
 *     name: "stripe",
 *     description: "Stripe payment events",
 *     secret: "STRIPE_WEBHOOK_SECRET",
 *     async handler({ request, env }) {
 *       const payload = await request.text();
 *       const signature = request.headers.get("stripe-signature") || "";
 *       const expected = await hmacSha256Hex(env.STRIPE_WEBHOOK_SECRET, payload);
 *       // Follow the provider's signed-payload recipe, then timingSafeEqual.
 *       if (!signature || !timingSafeEqual(signature, expected)) {
 *         return new Response("Invalid signature", { status: 400 });
 *       }
 *       return new Response("ok");
 *     },
 *   },
 * ]);
 */

/**
 * Discoverable events other apps (and this app) can subscribe to.
 * Emit with emitEvent() from request handlers.
 */
export const intrastackEvents = defineEvents([
  {
    name: "onHello",
    description: "Fired when /api/hello is called",
    payloadSchema: {
      type: "object",
      properties: { at: { type: "string" } },
    },
  },
]);

/**
 * Predefined automation handlers. Enable personal or app-level instances
 * from /__intrastack/admin#automations (manual, cron, or event triggers).
 * Handlers always run as the configuring user — use runId for idempotency.
 */
export const intrastackAutomations = defineAutomations([
  {
    name: "log_hello",
    description: "Record a hello automation run",
    scopes: ["personal", "app"],
    triggers: ["manual", "cron", "event"],
    events: ["onHello"],
    async handler({ identity, trigger, runId }) {
      return {
        ok: true,
        actor: identity.email,
        runId,
        triggerType: trigger.type,
      };
    },
  },
]);

/**
 * Notifications this app can send. App Settings lists them at
 * /__intrastack/admin#notifications — admins can disable individual names.
 * Send with sendNotification({ name, recipientEmail, title?, body }).
 */
export const intrastackNotifications = defineNotifications([
  {
    name: "hello",
    description: "Optional ping when /api/hello is called",
    channels: ["push"],
  },
]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/hello") {
      try {
        await emitEvent(env, request, {
          eventName: "onHello",
          payload: { at: new Date().toISOString() },
          idempotencyKey: `hello:${Date.now()}`,
        });
      } catch {
        // emitEvent requires deploy-time bindings; ignore locally if unset
      }
      // Preference-aware SMS (requires Twilio + member prefs). Uncomment to send:
      // try {
      //   await sendNotification(env, request, {
      //     name: "hello",
      //     recipientEmail: "teammate@example.com",
      //     title: "Hello",
      //     body: "The hello endpoint was called.",
      //   });
      // } catch {}
      return Response.json({ ok: true, message: "Hello from Intrastack" });
    }

    // Example: AI (requires Settings → AI + redeploy)
    // const result = await useAi(env, request, { prompt: "Say hello" });
    //
    // const { text } = await useAi(env, request, {
    //   prompt: "What's on the roadmap?",
    //   tools: [
    //     {
    //       name: "list_tickets",
    //       description: "List tickets",
    //       async handler() {
    //         return { items: [] };
    //       },
    //     },
    //   ],
    // });

    // Example: audited D1 write (createObject inserts the row and the audit event)
    // if (request.method === "POST" && url.pathname === "/api/items") {
    //   const body = await request.json();
    //   const label = typeof body.label === "string" ? body.label.trim() : "";
    //   if (!label) return Response.json({ error: "label required" }, { status: 400 });
    //   const item = await createObject(env, request, {
    //     // These items are intentionally shared by all signed-in app members.
    //     access: { scope: "app", writableColumns: ["label"] },
    //     table: "items",
    //     type: "item",
    //     data: { label },
    //   });
    //   return Response.json({ item });
    // }

    // Example: fuzzy object search (requires normalized columns + searchSchemaSql migration)
    // if (url.pathname === "/api/search") {
    //   const hits = await searchObjects(env, request, {
    //     query: url.searchParams.get("q") ?? "",
    //     types: [
    //       { table: "items", columns: ["id", "label"] },
    //     ],
    //   });
    //   return Response.json({ hits });
    // }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not found", { status: 404 });
  },
};
