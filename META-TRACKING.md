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

## Cloudflare Preview setup for PR #28

The Pages project is `pocket-retro-commerce` with production branch `main`.
Its stable branch Preview host is
`https://feature-meta-pixel-capi.pocket-retro-commerce.pages.dev`. Confirm
the deployment still points to the PR head before validating.

| Environment | D1 binding | Database | Database ID |
| --- | --- | --- | --- |
| Preview | `DB` | `pocket-retro-preview-db` | `52fe4671-177c-4158-85ed-1147e6afab48` |
| Production | `DB` | `pocket-retro-db` | `b547f84b-659d-42da-83f4-00de907f33ec` |

The binding IDs were checked against the effective Cloudflare project
configuration and the Preview database was identified by name and ID before
applying migration 0004. Only the five Meta tables and their indexes were
created. Preview still has a separate pending private-checkout migration
`0003_private_checkout.sql`; standard checkout can be used for this test.
For a fresh isolated Preview database, apply only this file after checking the
ID. Direct file execution is idempotent and does not mark Wrangler's migration
ledger.

```sh
npx wrangler@4.171.0 d1 info pocket-retro-preview-db --env preview --json
npx wrangler@4.171.0 d1 execute pocket-retro-preview-db --remote --env preview --file migrations/0004_meta_tracking.sql
```

In Cloudflare, open **Workers & Pages → pocket-retro-commerce → Settings**,
select **Preview**, and verify **Bindings → D1 → DB** against the ID above.
Use **Variables and Secrets → Add**. Select **Text** for listed variables and
**Secret** for both encrypted credentials. Enter secret values directly in the
dashboard. Save and redeploy the PR branch with Preview selected. Leave the
Production environment unchanged.

| Name | Type | Preview value |
| --- | --- | --- |
| `META_TRACKING_ENABLED` | Text | `false` during setup, then `true` only for the test run. |
| `META_PIXEL_ID` | Text | A dedicated test dataset with no production ad account, campaign, audience or optimization connection. The production dataset is rejected in test mode. |
| `META_PREVIEW_PIXEL_ID` | Text | The same dedicated dataset ID as `META_PIXEL_ID`. Required in test mode. |
| `META_GRAPH_API_VERSION` | Text | `v25.0`. Meta lists Graph API v25.0 as supported through July 29, 2028. |
| `META_TEST_EVENT_CODE` | Text | The session code from **Events Manager → Data Sources → dataset → Test Events**. Required by the server on non-production origins. |
| `META_CAPI_ACCESS_TOKEN` | Secret | The CAPI token generated for the same dataset. |
| `META_SHOPIFY_WEBHOOK_SECRET` | Secret | The client secret of the app registering the test-store webhook. |
| `SHOPIFY_STORE_DOMAIN` | Text | The exact test store's `myshopify.com` hostname, without a scheme. |

The non-production guards reject live-mode requests without a test code, and
Preview skips paid orders that Shopify has not marked as test orders.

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

## Shopify webhook ownership and registration

A read-only audit of production shop `3hny9f-0h.myshopify.com` confirmed
**Pocket Retro BI** has `read_orders`. **Pocket Retro Inventory Sync** does
not. **Pocket Retro Headless** is the documented Storefront sales channel
publication. Its Storefront token cannot register an Admin webhook. Prefer an
approved webhook app on the isolated test shop. If using Pocket Retro BI,
confirm it is authorized for this purpose, installed on the test shop, and
approved for any protected fields needed. Avoid changing the installed
Inventory Sync or Headless credentials. The webhook can report without email
when that protected field is unavailable.

1. Configure the test shop's existing Preview Storefront bindings
   `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_STOREFRONT_PRIVATE_TOKEN` and
   `SHOPIFY_PRODUCT_IDS` with test values. Use a test gateway and approved test
   SKU. Set `SHOPIFY_STOREFRONT_ENABLED`, `SHOPIFY_CART_ENABLED` and
   `SHOPIFY_PURCHASING_ENABLED` to `true` only in the isolated Preview when
   ready. Preserve production flags, inventory and product prices.
2. In Shopify's Dev Dashboard, open the approved test app and confirm
   `read_orders` and applicable protected customer data access. For a
   shop-specific subscription, use the app's **test-store Admin API** to call
   `webhookSubscriptionCreate` with topic `ORDERS_PAID`, JSON format, and
   destination `https://feature-meta-pixel-capi.pocket-retro-commerce.pages.dev/api/meta/shopify-paid`.
   Alternatively add `orders/paid` as an app-managed webhook subscription
   for the test app and release that test-app configuration. Track the
   subscription ID. Configure its signing app client secret in the Pages
   **Preview** secret `META_SHOPIFY_WEBHOOK_SECRET`. Keep Cloudflare Access
   on admin routes. The current preview webhook returns a Cloudflare Access
   redirect. Before registration, arrange approved public ingress limited to
   this signed webhook path. Keep Access on the rest of the Preview.
3. Confirm the active Shopify API version in the app. Follow the official
   subscription and raw-body signing docs below. A Storefront API token, Meta
   token, or signing secret belonging to a different Shopify app will not
   authenticate delivery.

## End-to-end Test Events acceptance

1. In Shopify **Settings → Customer events** and **Facebook & Instagram**,
   and in Meta Events Manager partner integrations, check for other senders
   on the same dataset. Keep the test isolated from production integrations.
2. Open the redeployed Preview. Confirm `GET /api/meta/track` returns
   `{"enabled":true}` with test configuration and that the protected admin
   routes still require authentication. Reject advertising and confirm no
   events appear. Accept in a new Preview visit and confirm CAPI test
   PageView and ViewContent. Update the cart and initiate checkout. Confirm
   the expected event names, actual cart contents and CAD amounts in Test
   Events. Test-code mode intentionally suppresses browser Pixel traffic,
   so use the mocked browser regression for paired browser/CAPI IDs.
3. Complete payment using the isolated Shopify test gateway. In Shopify's
   webhook delivery details, verify the event is `orders/paid`, contains
   `test: true`, and includes the opaque `pocket_retro_attribution` value
   in `note_attributes` and a presentment amount. It must not contain the
   consent cookie in the attributes. Confirm a single Purchase in Meta Test
   Events with the Shopify paid amount. Resend the delivery and confirm it
   does not create a second delivery or purchase record. Opening checkout
   or the confirmation page alone must not create Purchase.
4. Withdraw consent and repeat an ordinary Preview browsing action. Confirm
   there is no new event. Check **Advertising Measurement → Meta delivery
   and test events** for delivery totals. Set Preview tracking back to
   `false` after validation. Live authorization, a production migration and
   any production webhook registration remain separate steps.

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

- [Meta Graph API support schedule](https://developers.facebook.com/docs/graph-api/changelog/versions)
- [Shopify webhook registration](https://shopify.dev/docs/api/admin-graphql/latest/mutations/webhookSubscriptionCreate)
- [Cloudflare Pages bindings](https://developers.cloudflare.com/pages/functions/bindings/)

## Delivery diagnostics

The protected **Advertising Measurement → Meta delivery and test events**
section shows attempted sends, current eligibility, scheduled retries, HTTP
status, and numeric Meta error codes. **Process one eligible event** validates
an existing consented event with its original ID and without editing the
queue. **Process eligible retries** handles up to eight. A processed count
means the worker claimed and attempted the event. The reported delivered
count requires Meta to acknowledge receiving it. HTTP 202 from the browser
endpoint only acknowledges queuing.

The diagnostics use migration `0005_meta_delivery_diagnostics.sql`, which
adds a separate table and leaves existing events untouched. PR #28 Preview
uses the isolated preview database. For a future authorized rollout, apply the
new migration to the intended environment before deploying the updated worker.
Dashboard responses and live logs contain fixed reason labels and numeric
statuses only, never Graph API messages, request headers or payloads.

The Meta transport uses `redirect: "manual"` and rejects any 3xx response
without following it. The Pages compatibility date, `2026-10-01`, predates
Cloudflare's default support for `redirect: "error"`. The older send failed
before making an outbound request. **Test Meta connectivity** runs an
authenticated Preview diagnostic with an outbound, credential-free HTTPS GET
to the configured Graph events URL. A Meta HTTP response, including a 400
for the credential-free probe, confirms working DNS, TCP and TLS. The probe
also checks whether the deployed runtime accepts the older redirect option,
and never submits a test conversion. Use **Process one eligible event** for the
separate authenticated CAPI test.

## Pocket Retro CAPI Preview verification

The Shopify app **Pocket Retro CAPI** is installed on
`pocket-retro-preview.myshopify.com` with `read_orders`. Run the read-only
verifier from this branch in an interactive terminal:

```sh
node scripts/verify-shopify-capi.mjs
```

Enter the Client ID, then the hidden client secret prompt. The script generates
a temporary Admin token, verifies the shop and installed app, and reports
granted scopes and app-owned `ORDERS_PAID` subscription counts. It does not
print or store the token or secret. A matching subscription means no duplicate
should be added. Merchant-created webhooks are separate. Check Shopify Admin
**Settings → Notifications → Webhooks** for an existing paid-order delivery to
the same URL. Report only the counts for matching and other subscriptions.

In Cloudflare **Workers & Pages → pocket-retro-commerce → Settings → Preview**,
verify `DB` points to `pocket-retro-preview-db` and use the isolated Shopify
store credentials only. The private Storefront token is separate from the
temporary Admin token:

- `SHOPIFY_STORE_DOMAIN` must be `pocket-retro-preview.myshopify.com`.
- `SHOPIFY_STOREFRONT_PRIVATE_TOKEN` must be that test store's private Headless
  Storefront token. The token must have the existing read-product and cart
  permissions. Leave it encrypted.
- `SHOPIFY_PRODUCT_IDS` contains **test-store** GIDs. Map console editions
  to product GIDs and accessories to variant GIDs. Publish the intended test
  catalogue to that test store's Headless channel only.
- `META_SHOPIFY_WEBHOOK_SECRET` is the **Pocket Retro CAPI client secret**
  entered as an encrypted Preview secret. It is never the temporary Admin
  token or the private Storefront token.

In the signed-in [Preview admin](https://feature-meta-pixel-capi.pocket-retro-commerce.pages.dev/admin.html),
choose **Verify Preview Shopify configuration**. It checks the target domain
before any Shopify request, authenticates through the existing Storefront
client, and lists visible variant counts by mapping key. It does not create a
cart or update any setting. In the **test store's** Shopify Admin, open
**Settings → Payments** and confirm Shopify Payments is in test mode or the
Bogus Gateway is active. Check that only test credentials and test payment
methods will be used before enabling Preview checkout flags. A PayPal sandbox
setting in Cloudflare does not prove Shopify checkout is in test mode.

For the ingress exception, use the exact Preview alias and path
`feature-meta-pixel-capi.pocket-retro-commerce.pages.dev/api/meta/shopify-paid`.
An administrator can use **Zero Trust → Access controls → Applications →
Configure → Public hostname → Public path override**. Set the path to
`/api/meta/shopify-paid` without a wildcard and scope the override to the exact
branch hostname. If the Pages-managed application only exposes a wildcard
Preview destination, use a more-specific self-hosted application for that
exact host and path with a Bypass policy; do not apply the override to the
wildcard. Verify an unsigned POST reaches the application and is rejected with
HTTP 401 when the environment is configured, while `/admin.html`,
`/api/admin/meta`, and unrelated Preview paths still prompt for Cloudflare
Access.

After separate approval and a confirmed zero matching subscription count,
register a **shop-specific** JSON webhook using Admin GraphQL version
`2026-10`, topic `ORDERS_PAID` and URI
`https://feature-meta-pixel-capi.pocket-retro-commerce.pages.dev/api/meta/shopify-paid`.
The `webhookSubscriptionCreate` inputs are `topic: ORDERS_PAID` and
`webhookSubscription: { uri: "<exact destination>", format: JSON }`. Use
credentials of the same app and store verified by the script. Check the
mutation's `userErrors`, list subscriptions again, and verify precisely one
matching URI. Do not deploy a shared app-wide subscription to other shops.

- [Shopify client credentials grant](https://shopify.dev/docs/apps/build/authentication-authorization/client-credentials-grant)
- [List app-owned Shopify webhooks](https://shopify.dev/docs/api/admin-graphql/2026-10/queries/webhookSubscriptions)
- [Cloudflare Access path precedence and public overrides](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/app-paths/)

### Approved registration and simulated purchase

The verifier remains read-only by default. After reviewing merchant-created
webhooks under **Shopify Admin → Settings → Notifications → Webhooks**, and
authorizing this one Preview subscription, run:

```sh
node scripts/verify-shopify-capi.mjs --register
```

Enter the Client ID and hidden app secret in the terminal. Confirm that the
report shows the exact Preview shop, app, topic, destination, and zero existing
subscriptions before typing `REGISTER ORDERS_PAID`. The utility checks
subscriptions again after confirmation, registers one shop-specific JSON
webhook, and reads the list back. If Shopify's response is ambiguous, it reads
back without sending a second mutation. A healthy result is
`"subscriptions": {"exact": 1, "elsewhere": 0}`. An already-existing exact
subscription is shown without creating another.

For a single test checkout after registration:

1. Confirm **Shopify Admin → Settings → Payments** still shows the test gateway
   on `pocket-retro-preview.myshopify.com`. In **Settings → Customer events**,
   inspect connected app pixels and custom pixels for other Meta senders. Also
   inspect **Meta Events Manager → the test dataset → partner integrations**.
   Keep real credentials, real cards and live inventory out of the test.
2. Open the [branch Preview storefront](https://feature-meta-pixel-capi.pocket-retro-commerce.pages.dev/)
   in a signed-in fresh browser session. Accept advertising preferences, view a
   product, and add one available test variant to the cart. Keep Meta Test Events
   open. Without clicking any dashboard retry button, check that these fresh
   test events arrive automatically.
3. Start checkout through the Preview cart. Confirm the Shopify-hosted
   checkout belongs to the test shop and shows the expected test item and
   total. Use a test-only customer address and a mailbox you control. Do not
   share checkout links, order IDs or customer information in chat.
4. Select the configured test gateway. For Shopify's Test payment gateway
   (Bogus Gateway), use card name `Test payment gateway`, card number `1`,
   any future expiry and a three-digit CVV. For Shopify Payments test mode
   use Shopify's documented test card, never a real payment method.
5. Confirm the test order is marked **Paid** and has the
   `pocket_retro_attribution` additional detail. In Shopify webhook delivery
   logs, verify the paid notification reached the exact Preview URL.
   Verify one test Purchase in Meta with the actual amount and currency,
   then replay the same signed Shopify delivery if available. Acceptance
   requires a successful repeat webhook acknowledgement with no second D1
   Purchase or Meta send. Share only sanitized counts and HTTP statuses.

The app's browser implementation sends `fbq("track", "PageView", ...)` and
the server sends `event_name: "PageView"`; the custom-event branch is only
used for RemoveFromCart. Test-code mode suppresses the browser Pixel, so the
Test Events view shows the server PageView. Meta's comparison labels for
server events do not change the event name. Use the event details to check
**received from Server**, its exact event name and its processing status
before changing any event mapping. Access to Meta's UI is needed to confirm
the classification on the specific dataset.

- [Shopify payment gateway test settings](https://help.shopify.com/en/manual/checkout-settings/test-orders/payments-test-mode)

### If Shopify declines the subscription

The verifier reports the Shopify HTTP status, known GraphQL error codes, and
safe input field paths. It requests both `userErrors.field` and
`userErrors.message`. For the terminal report it maps recognized messages to
allowlisted explanations and withholds unknown text. This avoids disclosing
tokens, customer fields, or arbitrary Shopify error strings. A rejected or
ambiguous mutation is followed by a read-only listing, and is never retried
automatically. Share only the terminal's sanitized diagnostic block and
subscription counts.

`read_orders` authorizes the topic scope. Shopify's protected customer data
approval is separate and can't be inferred from `currentAppInstallation`
showing `read_orders`. The order-level event requires access to protected
customer data (Level 1). Optional identifying fields such as email are Level
2. The purchase handler works when Shopify omits email.

In Shopify **Dev Dashboard → Apps → Pocket Retro CAPI → Settings → Access
requests → Protected customer data access → Manage**, verify that **Customer
data** is granted or marked **Included by default**. If it is missing, select
only Customer data, provide the reason requested by Shopify (process paid
Preview order notifications and match them to a consented checkout), and
choose **Request access**. Shopify documents immediate access for custom apps
with that option. For a public distribution, follow its protected data review
process. Shopify documents an exception for apps used only for development
that allows testing after saving the access request. Do not request Level 2
fields or add order-write scopes for this test. If Shopify asks to update or
reauthorize the app installation, do that only in the Preview test shop.

After checking the grant, run the read-only utility again with a fresh token.
Only consider a new, explicitly approved registration attempt if Shopify
still reports zero matching and zero other subscriptions. If Level 1 already
shows **Included by default**, use the sanitized result to distinguish
destination validation, permissions, throttling, or an ambiguous response.
The prior generic failure does not establish which reason Shopify returned.

- [Shopify protected customer data and request steps](https://shopify.dev/docs/apps/launch/protected-customer-data)
- [Shopify 2026-10 webhook mutation](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/webhookSubscriptionCreate)
- [Shopify 2026-10 UserError schema](https://shopify.dev/docs/api/admin-graphql/2026-10/objects/UserError)


## Dataset isolation and production release checklist

Meta Test Events submissions can be used for targeting and ads measurement.
In Events Manager, create a dedicated dataset disconnected from production
advertising, generate its own CAPI token and Test Events code, and set both
Preview pixel ID variables to that dataset. Leave production settings alone.
Migration `0006_meta_dataset_isolation.sql` binds new events to their original
destination. Legacy rows with no verified destination stay in D1 and are
ineligible for delivery. Apply this migration explicitly to the verified Preview
database before deploying the updated branch.

- In protected Preview diagnostics, confirm the expected test Shopify store,
  isolated D1, enabled test checkout, and exact registered webhook. Verify
  the test gateway and absence of external fulfillment automation in Shopify.
- Start with a fresh browser visit. Confirm consented events arrive on their
  first attempt without an admin retry and a declined visit sends no events.
- Record the Shopify paid total including shipping, tax and discounts, and
  the currency. Verify the attribution reference, signed webhook, and one
  D1 Purchase with the matching value and currency. Require HTTP 200 with
  Meta reporting one accepted event and a signed duplicate delivery producing
  no extra send. Record aggregate results without customer or order identifiers.
- After separate release approval, verify the production binding and migration
  state, apply the outstanding Meta migrations only, and deploy with tracking
  disabled. Confirm checkout and Cloudflare Access still work. Use the
  production dataset and matching encrypted CAPI token, with no Test Events
  code. Confirm the production Shopify webhook and eliminate overlapping
  integrations before any separately authorized activation.
- To stop new sends, disable `META_TRACKING_ENABLED` for the affected deployment
  and redeploy. Preserve the queue for investigation.

[Meta Test Events and advertising measurement](https://developers.facebook.com/documentation/ads-commerce/conversions-api/using-the-api#testEvents)

### Production deployment and rollback

1. Obtain separate release and activation approvals. Record the known-good
   Cloudflare Pages deployment ID and capture a production D1 recovery
   bookmark under the normal change process. Verify the production binding
   before applying any outstanding migrations
   `0004_meta_tracking.sql`, `0005_meta_delivery_diagnostics.sql` and
   `0006_meta_dataset_isolation.sql` in order.
2. Configure production Pages with `META_TRACKING_ENABLED=false`,
   `META_PIXEL_ID=29998880216394782`, and `META_GRAPH_API_VERSION=v25.0`.
   Omit `META_TEST_EVENT_CODE` and `META_PREVIEW_PIXEL_ID`. Store the
   production dataset token in encrypted `META_CAPI_ACCESS_TOKEN` and the
   production Shopify webhook signing secret in encrypted
   `META_SHOPIFY_WEBHOOK_SECRET`. Keep the existing Shopify commerce
   bindings and verify their store identity without printing credentials.
3. Audit the production Shopify shop for overlapping Meta senders and paid
   webhooks. With approval, use the production app's `read_orders` scope
   and Level 1 protected customer data access to configure one JSON
   `ORDERS_PAID` subscription to
   `https://shoppocketretro.com/api/meta/shopify-paid`. The Preview
   registration script is pinned to the test store. Verify the production
   destination is reachable by Shopify while admin protections stay in place.
4. With tracking disabled, verify the checkout, inventory, and admin smoke
   checks. Review the documented Preview replay evidence and agree whether
   live redelivery evidence is required before activation. Keep the
   outstanding Events Manager PageView label under review. Verify the
   received event name and source on the dedicated dataset without adding
   a second PageView sender or renaming the event.
5. After activation approval, deploy the enabled configuration and monitor
   consent, webhook status, delivery, and duplicate counts. For rollback,
   set `META_TRACKING_ENABLED=false` and redeploy. If the application release
   regresses, restore the recorded known-good Pages deployment and verify
   tracking is off, checkout works, and admin routes remain protected.
   Preserve D1 records and forward-compatible schema. If the disabled
   webhook rejects deliveries, monitor Shopify retries and coordinate any
   approved subscription pause with the release owner.


### PR #28 Preview acceptance evidence

- Shopify Dev Dashboard confirmed the original `orders/paid` delivery from
  the Preview store returned HTTP 200 on attempt one in 379 ms. It used
  API 2026-10 and reported `X-Shopify-Test: true`.
- Preview D1 had exactly one attributed Purchase for 6699 cents CAD.
  Meta accepted it on attempt one with HTTP 200 on dataset
  `4154066924895203`.
- Live Shopify redelivery is unverified. The original delivery details
  exposed no resend or retry control. The automated signed replay test
  sends the same order twice, expects two HTTP 200 responses, and asserts
  one persisted event and one outbound Meta request.
- Meta accepted the server event under the exact name `PageView`. The
  Preview browser Pixel is disabled in Test Events mode. Compare the event
  detail's name and source with the specific screen that shows the custom
  label. Distinguish the received event from any separately configured custom
  conversion. No mapping change is justified by the current evidence.
