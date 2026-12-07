# Pocket Retro restock notifications

## Collection and consent

The storefront collects an unchecked, variant-only opt-in, email, intended delivery market and preferred quantity (1–20). It records the consent version and UTC timestamp. The public SKU is taken from the approved 18-edition matrix. A verified production Shopify variant ID is attached only when the dispatch eligibility check resolves it. Requests never reserve units or join Shopify marketing. Existing contacts and Marketplace customers are outside this flow.

The database stores normalized email and a salted-by-entropy cancellation token hash. A token is kept in the URL fragment and sent in the POST body only after confirmation. Success responses are deliberately indistinguishable for new and duplicate requests. Public signup never returns a cancellation link. Previously issued valid links still work. Future alert emails carry a signed cancellation link. Before an alert arrives, customers can contact support to cancel after ownership is verified. Keep subscriber records and exports private, and agree a retention and deletion policy before activating email. Signup uses origin and payload validation, a honeypot, and a bounded hourly write budget keyed by an IP digest. The browser opt-in does not verify ownership of the email address.

## D1 and endpoints

Apply `migrations/0001_restock_subscriptions.sql` to the existing storefront D1 database. It creates independent subscription, rate-limit, event and outbox tables and indexes. Phase 2 adds nullable inventory-item and location IDs to the event receipt table with `0002_restock_inventory_signal.sql`. Apply only approved, unapplied migrations. The production database is `pocket-retro-db`; Preview uses `pocket-retro-preview-db`. Back up privately before a production migration. Leave the independent finance database and previous storefront records in place.

| Endpoint | Authentication and purpose |
| --- | --- |
| POST `/api/restock/subscribe` | Same-origin JSON, variant opt-in |
| POST `/api/restock/unsubscribe` | Same-origin JSON with opaque variant cancellation key |
| GET `/api/admin/restock` | Existing Cloudflare Access JWT; filtered list, counts, delivery status and CSV export |
| GET/POST `/api/admin/restock/dispatch` | Access JWT; email preview or guarded dispatch with explicit `SEND RESTOCK <SKU>` confirmation |
| POST `/api/admin/restock/test-email` | Access JWT and same-origin JSON; sends only to the configured test inbox with no subscription or inventory changes. Configuration failures return missing binding names, an invalid recipient indicator or a disabled flag without values. Runtime diagnostics distinguish the D1 binding, D1 rate-limit query, template, provider connection, provider HTTP status and uncertain receipt |
| GET `/api/admin/restock/shopify-status` | Access JWT; verifies the production shop and exact read-only installation scopes with dispatch off |
| GET `/api/restock/aggregate` | A dedicated aggregate-only bearer secret; no addresses or per-subscriber records |
| POST `/api/restock/shopify-inventory` | Shopify HMAC and allowed shop/topic; writes deduplicated event receipts, with no send on receipt |
| GET/POST `/api/restock/reconcile` | Separate reconcile bearer secret; scheduled or event-informed SKU sweep when enabled |

## Inventory and dispatch

Keep `RESTOCK_DISPATCH_ENABLED` and `RESTOCK_AUTO_ENABLED` unset or false until final acceptance. `RESTOCK_COLLECTION_DISABLED=true` pauses collection independently. Admin preview works with dispatch disabled. The standalone scheduled Worker is not deployed by Phase 2. Its default configuration is inactive. When enabled, it fetches an authenticated plan and posts bounded SKU reconciliations. The plan prioritizes recent signed inventory events that match the approved inventory item and location. A periodic sweep covers the other approved SKUs with pending demand. Webhook receipt never initiates a send.

Dispatch requires the production branch, the exact approved Shopify shop, storefront/cart/purchasing flags, verified Shopify read-only credentials, and a fresh per-SKU approval. Set `RESTOCK_VERIFIED_RELEASES` to an object keyed by SKU. Each entry needs `variantId`, `locationId`, explicit `markets`, `releaseKey`, `verifiedAt` as Unix seconds, `maxUnits` and `verifiedImage`. Provide the optional numeric `inventoryItemId` to prioritize matching webhook events. Renew verification only after reconciling supplier or physical units, delivery location and market, approved photo and actual checkout. The approval expires after 24 hours. Use one release key across markets for the same verified inventory allocation.

The engine checks active product, tracked positive available inventory at the approved active online-fulfilling location, and the exact Admin-returned variant and location IDs. It checks the Storefront channel and market’s sellability and CAD price. It rechecks before sending. Queue writes are bounded to eligible units and up to ten subscriptions per execution. A subscription receives at most one restock notification. The outbox has a send lease and a stable provider idempotency key. Retries use backoff and stop within the provider’s idempotency window. Uncertain sends require review. Sent denotes provider acceptance. Inbox delivery and conversion attribution are unavailable until proven separately. Cancelled requests are excluded from dispatch; an email already submitted to the provider can still arrive.

## Phase 2 configuration and acceptance

Keep `RESTOCK_DISPATCH_ENABLED=false` and `RESTOCK_AUTO_ENABLED=false` throughout acceptance. Keep storefront purchasing disabled.

| Where | Setting | Purpose |
| --- | --- | --- |
| Pages production | `RESTOCK_SHOPIFY_CLIENT_ID`, `RESTOCK_SHOPIFY_CLIENT_SECRET` | Existing Inventory Sync app credentials. Never put these in source or logs. |
| Pages production | `RESTOCK_PRODUCTION_SHOP` | Exact approved `myshopify.com` domain, also matching `SHOPIFY_STORE_DOMAIN`. |
| Pages admin test environment | `RESTOCK_TEST_EMAIL_ENABLED`, `RESTOCK_TEST_EMAIL_RECIPIENT` | Explicit isolated test switch and one operator-controlled inbox. Leave disabled outside the test window. |
| Pages and scheduler | `RESTOCK_RECONCILE_KEY` | Shared high-entropy bearer secret scoped to reconciliation. Keep separate from the BI key. |
| Scheduler | `RESTOCK_SCHEDULER_ENABLED` | Default false. Enables the caller only after separate approval. |
| Pages webhook | `RESTOCK_WEBHOOK_SECRET`, `RESTOCK_WEBHOOK_SHOP` | Existing Shopify signing material and exact allowed shop. |

The client grant posts to the exact shop's `/admin/oauth/access_token` endpoint. The token stays in the isolate, refreshes ahead of Shopify's returned expiry, and gets one renewal attempt after authentication failure. The requested scopes are managed at installation. The app must have exactly `read_products,read_inventory,read_locations`. Shopify lists `read_markets_home` as an alternative scope for Location. Existing location and inventory scopes are sufficient for that object. [Location scope reference](https://shopify.dev/docs/api/admin-graphql/latest/objects/Location) The returned shop must match and must be a non-development shop. A legacy `RESTOCK_ADMIN_READ_TOKEN` remains usable when both client credentials are absent and the same identity and scope checks pass. Partial or rejected client credentials fail closed.

The protected Shopify check reports fixed diagnostic codes for missing credentials, shop configuration mismatch, OAuth rejection, scope mismatch, GraphQL authorization, shop identity, development-store rejection, and separate OAuth and GraphQL transport, HTTP, JSON and response-validation failures. The response includes the stage and upstream HTTP status when available. It does not return Shopify payloads or credential values. Shopify requests reject redirects without following them using manual redirect mode, which works with the Pages compatibility date. Pages Preview may intentionally point checkout at the separate development shop. In the protected Preview only, the identity check can then target the pinned production Shopify shop independently. Dispatch still requires both configured shop domains to match.

1. Review the code and confirm the existing flags are false. Back up the storefront database, apply `0002` to isolated Preview, and repeat migration, contract and UI tests. Apply it to production only after approval.
2. Confirm the Inventory Sync credentials are installed on the intended production shop. After an approved Pages release, use **Check Shopify connection** in protected admin. It requires no stock writes or purchasing switch.
3. Review the sender and set the controlled inbox. With dispatch and purchasing off, enable only `RESTOCK_TEST_EMAIL_ENABLED`, select a SKU and send a **TEST** message. Check the inbox, branding and sender. Provider acceptance alone is not proof of inbox delivery. Disable the test switch afterward.
4. Configure an `INVENTORY_LEVELS_UPDATE` Shopify webhook with the approved read-only app, using `https://shoppocketretro.com/api/restock/shopify-inventory`. Use its HTTPS HMAC signing secret and exact Shopify shop. Verify signed delivery, duplicate receipt handling and approved item/location matching with an isolated event. Do not use production inventory changes as a test.
5. Review the separate Worker in `workers/restock-reconciler`. Run `wrangler deploy --dry-run --config workers/restock-reconciler/wrangler.toml`. After approval, deploy that config independently with the scheduler disabled and provision the reconcile secret through the dashboard or `wrangler secret put RESTOCK_RECONCILE_KEY --config workers/restock-reconciler/wrangler.toml`. The default Cron is `*/5 * * * *` UTC. Change the Cron in its config if needed. It has no public URL or database binding. Stop the caller with its own switch.
6. Separately verify actual checkout, eligible release allocation and supplier coverage before considering any dispatch flag. Recheck the BI aggregate view and storefront cancellation after release.

### Production cutover and rollback

1. Leave purchasing, test email, dispatch, automatic dispatch and the scheduler disabled. Confirm the encrypted runtime settings independently in Cloudflare. Provider acceptance alone is insufficient for activation. Verify actual inbox delivery and obtain a valid business mailing address for the message footer.
2. At approval, refresh the private D1 export and verify an isolated restore before applying the migration. The Production binding is `DB` on `pocket-retro-db`. Check `PRAGMA table_info(restock_inventory_events)` and apply `migrations/0002_restock_inventory_signal.sql` once against that database. Verify both new columns and `restock_inventory_signal_recent` before letting the new Pages code serve requests.
3. Merge the approved storefront PR to `main`, wait for the Pages build and check that the canonical deployment matches the merge SHA. Confirm storefront purchasing is still disabled, anonymous admin access is rejected, and the existing aggregate client and catalogue still work. Test webhook and scheduler behavior with fixtures and keep their dispatch gates closed.
4. Register the shop-specific `INVENTORY_LEVELS_UPDATE` HTTPS subscription for the existing Inventory Sync app after the endpoint and signing configuration are ready. Verify the app-owned subscription list first to avoid duplicates. Use the exact allowed shop and the app's signing secret. The webhook validates HMAC and queues only a deduplicated inventory signal. It can neither change Shopify inventory nor dispatch email.
5. For the independent scheduler, provision the same dedicated `RESTOCK_RECONCILE_KEY` to Pages and to the scheduler through the secret store. Deploy the Worker with its five-minute cron and `RESTOCK_SCHEDULER_ENABLED=false`. The endpoint separately requires automatic dispatch, the eligible product configuration and production purchasing to be enabled before doing any reconciliation.

The pre-Phase-2 rollback target is Pages deployment `8de58f2b-bb09-43d7-b828-481a40ed9f76` (commit `0eda55a7f4a421a333999ae0c189506719e57cf0`). Reconfirm that target immediately before release in case an unrelated storefront release intervenes.

For rollback, keep both dispatch flags and the scheduler and test switches false, remove or pause the webhook if needed, and restore the preceding Pages deployment. Keep the additive D1 migration and records. Apply the previous scheduler deployment independently if it was installed. Preserve all existing secrets, storefront purchasing restrictions and the BI Worker.

## Email provider and launch gates

Shopify documents a waitlisted workflow through Shopify Messaging, and its marketing email action requires marketing opt-in. The existing headless Pages opt-in is deliberately independent. No supported general-purpose send endpoint has been established for these D1 subscribers. Review Shopify's native workflow only if it can preserve the variant-only consent and all stock and checkout gates. [Shopify workflow examples](https://help.shopify.com/en/manual/shopify-flow/getting-started/workflow-examples) · [Shopify Flow troubleshooting](https://help.shopify.com/en/manual/shopify-flow/create/troubleshoot)

The prepared adapter uses Resend’s send API and a scoped send-only token. Its published free allowance is up to 3,000 transactional emails per month and 100 per day. Approve the processor, subdomain/DNS, sender identity and mailing address, then verify DKIM and aligned SPF/DMARC and deliver to a controlled inbox first. Require a reviewed consent and opt-out policy, and consider email ownership verification before sending to the public list. No provider is provisioned by this change. [Resend pricing](https://resend.com/pricing?product=transactional) · [CRTC consent and unsubscribe guidance](https://crtc.gc.ca/eng/com500/faq500.htm)

Provide `RESTOCK_EMAIL_SEND_KEY`, `RESTOCK_EMAIL_FROM`, `RESTOCK_SENDER_MAILING_ADDRESS`, `RESTOCK_UNSUBSCRIBE_SECRET`, `RESTOCK_ADMIN_READ_TOKEN`, and the verified release configuration through the production secret store. Register the inventory webhook only after approving its app and scopes, and configure `RESTOCK_WEBHOOK_SECRET` and `RESTOCK_WEBHOOK_SHOP`. Run a controlled test, check messages and unsubscribe, then separately approve manual and automatic activation. Disable both dispatch flags immediately in an incident. Purchasing stays governed by the existing Shopify release procedure.

BI uses only aggregate counts and integer CAD cents at listed prices. The Worker has its own deployment and D1 binding. Store `RESTOCK_AGGREGATE_KEY` as an encrypted secret in the storefront Pages production environment and the independent BI Worker. Delivery metrics and potential demand are separate from orders and realized revenue.
