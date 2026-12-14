# Meta advertising measurement

The storefront starts with tracking off. This branch does not enable tracking,
change purchase flags, register webhooks, modify Shopify or publish ads.

## Architecture

- The storefront requests advertising consent before loading Meta Pixel or
  recording first-party advertising analytics. Reject and Advertising preferences
  are available on both storefront shells. The consent cookie is Secure,
  HttpOnly and SameSite=Lax. Its server record expires after 30 days.
- Allowlisted browser events use the same ID for Pixel and CAPI. A consented
  browser sends PageView, ViewContent, Search without the search text, and
  successful regular Shopify cart and checkout changes. The catalogue-only
  legacy storefront cannot complete purchases. Search is measured where the
  legacy catalogue search exists.
- Shopify carts carry an opaque checkout reference, never a consent cookie or
  customer data in cart attributes. The reference also works with the existing
  private Shopify checkout. Payment on Shopify is measured by the signed
  `orders/paid` webhook only. There is intentionally no browser Purchase on
  the Shopify confirmation page. Private checkout is measured at payment.
- If the legacy ordering flow is re-enabled separately, newly consented orders
  can be linked at reservation. Purchase is emitted only after PayPal capture
  verification or a protected Interac paid transition. Previously created
  orders without a consent record are excluded.
- Order IDs are hashed into deterministic Purchase IDs, and D1 inserts each ID
  at most once. Successful and terminal deliveries clear queued payloads.
  Withdrawal deletes consent and checkout linkage and prevents future queued
  sends. It cannot retract a request already sent to Meta.
- Browser Pixel is limited to clean storefront URLs and safe referrers. On
  links with query strings or fragments, advertising activity uses the CAPI
  relay with a path-only source URL. This keeps query strings, invitation
  fragments and checkout URLs out of the Pixel. Configure attribution using
  non-personal UTM slugs only. The click ID is retained in Meta's `fbc`
  format. Automatic Pixel configuration is disabled.
- The protected admin panel shows first-party consented activity, campaign and
  referral breakdowns, and delivery results. Sessions use a per-tab visit
  identifier with a 30-minute inactivity window. Conversion rate is confirmed
  tracked orders divided by consented sessions in the selected period, not an
  all-site or advertising-platform conversion rate. Periods are rolling
  1/7/30/365 days. Revenue is shown by observed currency without conversion.
  Test deliveries are excluded from the first-party metrics.

## Cloudflare setup

Apply migration `0004_meta_tracking.sql` to the correct Pages D1 binding
before enabling the feature. Use isolated preview first.

```sh
npx wrangler d1 migrations apply DB --remote --env preview
npx wrangler d1 migrations apply DB --remote
```

Run the production command only during an approved release. Confirm that each
command targets the intended D1 database before approving the migration.

| Variable | Setup |
| --- | --- |
| `META_TRACKING_ENABLED` | Leave unset or `false` until authorized. |
| `META_PIXEL_ID` | Production dataset/Pixel `29998880216394782`. |
| `META_GRAPH_API_VERSION` | `v25.0`, or a supported version verified against Meta's current release notes. |
| `META_CAPI_ACCESS_TOKEN` | Encrypted Pages secret, generated for the dataset in Meta Events Manager. |
| `META_TEST_EVENT_CODE` | Optional Events Manager Test Events code. When present, the browser Pixel is suppressed and CAPI uses the test code. |
| `META_SHOPIFY_WEBHOOK_SECRET` | Encrypted Pages secret used by the Shopify webhook subscription to sign deliveries. Use the app client secret for app-managed subscriptions. |
| `SHOPIFY_STORE_DOMAIN` | Existing exact `myshopify.com` hostname. |

The ad account `1023747120231980` is for verifying dataset ownership and access
in Meta. This code does not use the account for Ads Insights. Keep all tokens
out of deployment logs, customer-facing settings and source control.

Set up the queue worker after preview verification if unattended delivery and
retention are required. It has no HTTP routes, runs every five minutes and uses
the same D1 binding, Pixel, Graph version, secret and test/live mode as Pages.
The checked-in Worker configuration remains disabled. Use a separately
configured preview Worker and preview D1 to test it. The admin retry button can
process eight eligible events at a time. If no worker is deployed, use that
button regularly for retries and retention cleanup. Retries are bounded and
reuse the original event ID.

## Shopify and Meta setup

1. Review Shopify **Settings → Customer events** and the **Facebook &
   Instagram** sales channel. In Meta Events Manager, inspect connected
   partner integrations for the same dataset. Confirm this integration is
   the sole source of Headless Purchase events or coordinate a shared event ID
   strategy before enabling it. The repository has no existing Meta Pixel
   implementation, but installed Shopify pixels and channel settings are
   external and must be audited by an authorized operator.
2. Use an installed Shopify app with `read_orders` and the applicable
   protected customer data approval. Subscribe to `ORDERS_PAID` on a supported
   Admin API version, initially pointing to the isolated preview endpoint
   `/api/meta/shopify-paid`. Use the production address
   `https://shoppocketretro.com/api/meta/shopify-paid` only after approval.
   Keep the webhook callable by Shopify and retain Cloudflare Access on
   `/admin.html` and `/api/admin/*`. The webhook verifies raw-body HMAC,
   shop identity, paid state, order ID, consent and currency. Verify the actual
   paid-order payload includes the checkout reference in `note_attributes`
   and the presentment-money price set. A webhook without these is excluded.
3. With a test store or approved test transaction, set the Test Events code
   and enable tracking in preview. Accept advertising preferences, view a
   product, and complete a test checkout. Check Meta Test Events and the
   protected Advertising Measurement admin panel, including a retried
   delivery. Verify that rejection and withdrawal prevent future sends.
4. Confirm privacy wording and consent behavior against your operational and
   jurisdictional requirements. Confirm production purchase flags separately.
   Activate live measurement only after explicit approval. Clear the Test
   Events code, set the intended dataset secrets and enable Pages and the
   outbox worker consistently. Orders processed in test mode are intentionally
   never replayed as live conversions.

This integration does not insert a Pixel into Shopify Checkout or an order
status page. Storefront-to-checkout attribution depends on cart attribute
propagation. Shopify storefront app settings, protected customer data grants,
actual Meta delivery and Shopify checkout propagation require operator
verification. No ad spend, ROAS, CPA or Meta-attributed dashboard data is
estimated in the admin UI.

- [Meta event parameters](https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/)
- [Meta event deduplication](https://developers.facebook.com/documentation/ads-commerce/conversions-api/deduplicate-pixel-and-server-events)
- [Shopify webhook signatures](https://shopify.dev/docs/apps/build/webhooks/verify-deliveries)
- [Shopify cart attribute mutation](https://shopify.dev/docs/api/storefront/2026-04/mutations/cartAttributesUpdate)
