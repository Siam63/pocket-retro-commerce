# Pocket Retro restock notifications

## Collection and consent

The storefront collects an unchecked, variant-only opt-in, email, intended delivery market and preferred quantity (1–20). It records the consent version and UTC timestamp. The public SKU is taken from the approved 18-edition matrix. A verified production Shopify variant ID is attached only when the dispatch eligibility check resolves it. Requests never reserve units or join Shopify marketing. Existing contacts and Marketplace customers are outside this flow.

The database stores normalized email and a salted-by-entropy cancellation token hash. A token is kept in the URL fragment and sent in the POST body only after confirmation. Success responses are deliberately indistinguishable for new and duplicate requests. The response supplies a cancellation link for a new request. A repeat request keeps the original subscription and link. Keep subscriber records and exports private, and agree a retention and deletion policy before activating email. Signup uses origin and payload validation, a honeypot, and a bounded hourly write budget keyed by an IP digest. The browser opt-in does not verify ownership of the email address.

## D1 and endpoints

Apply `migrations/0001_restock_subscriptions.sql` to the existing storefront D1 database. It creates independent subscription, rate-limit, event and outbox tables and indexes. The production database is `pocket-retro-db`; Preview uses `pocket-retro-preview-db`. Back up privately before a production migration. Leave the independent finance database and previous storefront records in place.

| Endpoint | Authentication and purpose |
| --- | --- |
| POST `/api/restock/subscribe` | Same-origin JSON, variant opt-in |
| POST `/api/restock/unsubscribe` | Same-origin JSON with opaque variant cancellation key |
| GET `/api/admin/restock` | Existing Cloudflare Access JWT; filtered list, counts, delivery status and CSV export |
| GET/POST `/api/admin/restock/dispatch` | Access JWT; email preview or guarded dispatch with explicit `SEND RESTOCK <SKU>` confirmation |
| GET `/api/restock/aggregate` | A dedicated aggregate-only bearer secret; no addresses or per-subscriber records |
| POST `/api/restock/shopify-inventory` | Shopify HMAC and allowed shop/topic; writes deduplicated event receipts, with no send on receipt |
| POST `/api/restock/reconcile?sku=...` | Separate reconcile bearer secret; scheduled or event-informed SKU sweep when enabled |

## Inventory and dispatch

Keep `RESTOCK_DISPATCH_ENABLED` and `RESTOCK_AUTO_ENABLED` unset or false until final acceptance. `RESTOCK_COLLECTION_DISABLED=true` pauses collection independently. Admin preview works with dispatch disabled. The scheduled caller is not provisioned. Once approved, the operator can schedule SKU reconciliation periodically and use inventory event receipts as an early sweep signal. The webhook stores a deduplication receipt only. It does not record a location as verified or forward raw inventory data.

Dispatch requires the production branch, the exact approved Shopify shop, storefront/cart/purchasing flags, a read-only Shopify Admin token, and a fresh per-SKU approval. Set `RESTOCK_VERIFIED_RELEASES` to an object keyed by SKU. Each entry needs `variantId`, `locationId`, explicit `markets`, `releaseKey`, `verifiedAt` as Unix seconds, `maxUnits` and `verifiedImage`. Renew verification only after reconciling supplier or physical units, delivery location and market, approved photo and actual checkout. The approval expires after 24 hours. Use one release key across markets for the same verified inventory allocation.

The engine checks active product, tracked positive available inventory at the approved active online-fulfilling location, and the Storefront channel and market’s sellability and CAD price. It rechecks before sending. Queue writes are bounded to eligible units and up to ten subscriptions per execution. A subscription receives at most one restock notification. The outbox has a send lease and a stable provider idempotency key. Retries use backoff and stop within the provider’s idempotency window. Uncertain sends require review. Sent denotes provider acceptance. Inbox delivery and conversion attribution are unavailable until proven separately. Cancelled requests are excluded from dispatch; an email already submitted to the provider can still arrive.

## Email provider and launch gates

Shopify documents a waitlisted workflow through Shopify Messaging, and its marketing email action requires marketing opt-in. The existing headless Pages opt-in is deliberately independent. No supported general-purpose send endpoint has been established for these D1 subscribers. Review Shopify's native workflow only if it can preserve the variant-only consent and all stock and checkout gates. [Shopify workflow examples](https://help.shopify.com/en/manual/shopify-flow/getting-started/workflow-examples) · [Shopify Flow troubleshooting](https://help.shopify.com/en/manual/shopify-flow/create/troubleshoot)

The prepared adapter uses Resend’s send API and a scoped send-only token. Its published free allowance is up to 3,000 transactional emails per month and 100 per day. Approve the processor, subdomain/DNS, sender identity and mailing address, then verify DKIM and aligned SPF/DMARC and deliver to a controlled inbox first. Require a reviewed consent and opt-out policy, and consider email ownership verification before sending to the public list. No provider is provisioned by this change. [Resend pricing](https://resend.com/pricing?product=transactional) · [CRTC consent and unsubscribe guidance](https://crtc.gc.ca/eng/com500/faq500.htm)

Provide `RESTOCK_EMAIL_SEND_KEY`, `RESTOCK_EMAIL_FROM`, `RESTOCK_SENDER_MAILING_ADDRESS`, `RESTOCK_UNSUBSCRIBE_SECRET`, `RESTOCK_ADMIN_READ_TOKEN`, and the verified release configuration through the production secret store. Register the inventory webhook only after approving its app and scopes, and configure `RESTOCK_WEBHOOK_SECRET` and `RESTOCK_WEBHOOK_SHOP`. Run a controlled test, check messages and unsubscribe, then separately approve manual and automatic activation. Disable both dispatch flags immediately in an incident. Purchasing stays governed by the existing Shopify release procedure.

BI uses only aggregate counts and integer CAD cents at listed prices. The Worker has its own deployment and D1 binding. Store `RESTOCK_AGGREGATE_KEY` as an encrypted secret in the storefront Pages production environment and the independent BI Worker. Delivery metrics and potential demand are separate from orders and realized revenue.
