# Pocket Retro Commerce

Pocket Retro's custom Cloudflare Pages storefront uses Shopify Storefront API 2026-04 for published catalogue items and cart operations. Shopify hosts checkout and records successful purchases in Shopify Orders. The existing D1 binding backs the historical admin, referrals and contact records.

## Local verification

Use Node.js 22 or newer. Run `node --test` for the mocked Shopify and legacy pricing suites. Run `npx wrangler pages functions build --outdir /tmp/pocket-retro-pages` to compile the Pages Functions. For a local browse-only preview, use `npx wrangler pages dev public` with local D1 and no Shopify credentials. The console selector, gallery and accessory descriptions are available before Shopify is configured.

## Shopify and Cloudflare configuration

In Shopify, use the Headless sales channel to create a storefront and obtain its **private Storefront API access token**. Grant `unauthenticated_read_product_listings`, `unauthenticated_read_checkouts` and `unauthenticated_write_checkouts` for this integration. The implementation uses `ProductVariant.availableForSale` and does not need inventory quantities, Admin API tokens, customer access scopes or Shopify order-write scopes.

Set the following independently for Cloudflare Pages Preview and Production. Use an isolated, access-restricted preview with a test Shopify store for checkout acceptance. Local secrets can go in a gitignored `.dev.vars` file.

| Setting | Value |
| --- | --- |
| `SHOPIFY_STOREFRONT_ENABLED` | Defaults off. Routes public shopping pages to the Shopify storefront when set to the exact string `true`. |
| `SHOPIFY_STORE_DOMAIN` | Production store is `3hny9f-0h.myshopify.com`. Use the corresponding test store for checkout acceptance. |
| `SHOPIFY_STOREFRONT_PRIVATE_TOKEN` | **Pages runtime secret.** Keep the value out of Git, front-end bundles, analytics and logs. |
| `SHOPIFY_PRODUCT_IDS` | JSON object mapping console edition keys to existing Shopify product GIDs and accessory keys to individual Shopify variant GIDs. See below. |
| `SHOPIFY_CHECKOUT_HOST` | Optional exact hostname for local and integration fixtures. Deployed storefronts require their own Shopify shop hostname. |
| `SHOPIFY_CART_ENABLED` | Defaults off. Set to the exact string `true` to allow carts on the approved environment. |
| `SHOPIFY_PURCHASING_ENABLED` | Defaults off. Both flags must be `true` for the server to return a hosted checkout URL. Keep this off on public environments until approval and acceptance testing are complete. |

Production ID mapping verified against the connected Shopify Admin (use test IDs for staging)

```json
{
  "standard": "gid://shopify/Product/16001732542709",
  "dual": "gid://shopify/Product/16001732673781",
  "silicone-case": "gid://shopify/ProductVariant/68687044542709",
  "screen-protectors-2": "gid://shopify/ProductVariant/68687044739317",
  "sd-card-reader": "gid://shopify/ProductVariant/68687044837621",
  "tempered-glass-2pack": "gid://shopify/ProductVariant/68687045132533",
  "hard-shell-case-only": "gid://shopify/ProductVariant/68687045329141",
  "sd-tf-card-holder": "gid://shopify/ProductVariant/68687045427445",
  "bundle": "gid://shopify/ProductVariant/68687045558517"
}
```

Use the existing Standard and Dual RAM products. The legacy `lite` mapping is ignored. Verify 3 Standard and 12 Dual RAM variants with a `Color` or `Colour` option whose values match [the storefront labels](public/catalogue.js), ignoring case. Keep Frost White and Pure White distinct, and Volcanic Red and Transparent Red distinct. For each variant verify the actual photo, Shopify SKU, price in the Canadian market, and availability. The 15 public options and their CAD list prices were verified in Admin. The Storefront API can verify availability once they are published. The storefront omits ambiguous colour mappings and prices Shopify returns in a currency other than CAD. It shows planned edition pricing until Shopify has a published CAD price for the edition. Review draft Shopify product titles, descriptions, images and other sales channels for unsupported storage and game claims before publication.

Map existing accessory listings or approved equivalents using the keys `silicone-case`, `screen-protectors-2`, `sd-card-reader`, `tempered-glass-2pack`, `hard-shell-case-only`, `sd-tf-card-holder` and `bundle`. Unmapped or unpublished accessories remain browsable with purchasing disabled. The console selector can add the mapped case and protector set in the same Shopify cart mutation. Configure any bundle savings or product promotions in Shopify before advertising them.

Products must be active and published to the storefront's Shopify sales channel before they can be purchased. Production publication, inventory changes and deployment require explicit approval.

## Console cart review

The browser uses only variant IDs found through the Storefront product mapping. The following Admin snapshot is for verification. Preview stores have different IDs. Active in Shopify Admin does not establish publication to the Headless channel or checkout availability.

| Edition | Colour | Production Shopify variant | Admin price |
| --- | --- | --- | --- |
| Standard | Frost White | `gid://shopify/ProductVariant/68687043985653` | $55.00 CAD |
| Standard | Amethyst Purple | `gid://shopify/ProductVariant/68687044018421` | $55.00 CAD |
| Standard | Vanta Black | `gid://shopify/ProductVariant/68687044051189` | $55.00 CAD |
| Dual RAM | Sapphire Blue | `gid://shopify/ProductVariant/68687044247797` | $77 CAD |
| Dual RAM | Emerald Green | `gid://shopify/ProductVariant/68687044280565` | $77 CAD |
| Dual RAM | Frost White | `gid://shopify/ProductVariant/68687044313333` | $77 CAD |
| Dual RAM | Amethyst Purple | `gid://shopify/ProductVariant/68687044346101` | $77 CAD |
| Dual RAM | Vanta Black | `gid://shopify/ProductVariant/68687044378869` | $77 CAD |
| Dual RAM | Volcanic Red | `gid://shopify/ProductVariant/68687044411637` | $77 CAD |
| Dual RAM | Lake Blue | `gid://shopify/ProductVariant/68687044444405` | $77 CAD |
| Dual RAM | Sunburst Yellow | `gid://shopify/ProductVariant/68701327458549` | $77 CAD |
| Dual RAM | Rose Pink | `gid://shopify/ProductVariant/68701327491317` | $77 CAD |
| Dual RAM | Solar Orange | `gid://shopify/ProductVariant/68701327524085` | $77 CAD |
| Dual RAM | Pure White | `gid://shopify/ProductVariant/68701327556853` | $77 CAD |
| Dual RAM | Transparent Red | `gid://shopify/ProductVariant/68701327589621` | $77 CAD |

The R36S Original price changed to $77 CAD, with free Canadian shipping included, on December 29, 2026. Change it in Shopify and in `public/catalogue.js` together, because the storefront shows the catalogue price until Shopify responds. The storefront uses Shopify prices for purchasable products and Shopify calculates final totals. The legacy D1 holiday code has its own window and is not the scheduler for Shopify prices.

Add to Cart opens the existing cart. Buy Now adds the selected item and any selected bundle to the current cart, then uses the same hosted checkout flow. Existing items remain in the cart. Shopify warnings interrupt the handoff so customers can review adjustments. The cart cookie and existing D1 attribution schema are reused, so this change needs no D1 migration. Enable the cart and purchasing flags for checkout acceptance only on an isolated test store with a test gateway and supplier automation disabled.

## Production activation for PR #30

1. Complete the protected Shopify Preview checks for Buy Now, a valid discount,
   single-console Canadian shipping and checkout tax. Confirm that Preview
   uses `pocket-retro-preview.myshopify.com` and its own private Storefront token
   and product IDs. The mixed-cart test order was paid in Bogus Gateway, with
   one Standard and one Dual RAM console, free shipping and a $119.98 CAD total.
2. After release approval, set all three flags to the exact string `false` in
   Cloudflare Pages **Production**. Confirm the `DB` binding points to
   `pocket-retro-db` (`b547f84b-659d-42da-83f4-00de907f33ec`). Verify the production
   Headless private token belongs to `3hny9f-0h.myshopify.com`, and that the
   Production product mappings use the two production product IDs above.
   Keep any accessory mappings limited to approved variants. Merge and deploy.
3. Set `SHOPIFY_STOREFRONT_ENABLED=true`, leaving
   `SHOPIFY_CART_ENABLED=false` and `SHOPIFY_PURCHASING_ENABLED=false`.
   Deploy the configuration and verify the homepage and `/consoles` show
   the Shopify-backed catalogue at the normal storefront URLs. Confirm 15
   console variants, no Lite offer, holiday prices, and working admin and
   product navigation.
4. Set `SHOPIFY_CART_ENABLED=true` and deploy again while purchasing remains
   disabled. Verify cart mutations and cart persistence from the main
   navigation. Confirm Shopify's shipping rules, discount eligibility,
   tax registration and expected destination tax, and the payment capture
   setting in production Admin before requesting checkout activation.
5. With separate checkout approval, set `SHOPIFY_PURCHASING_ENABLED=true`
   and deploy. Verify the returned HTTPS checkout URL belongs to
   `3hny9f-0h.myshopify.com` and review the cart totals before payment.
   If the Shopify shop returns another hostname, review the host and
   allowlist change before enabling checkout.

A rollback can set the three flags to `false` and redeploy the known-good
storefront. Previously issued Shopify checkout URLs can outlive a Pages
configuration rollback. If ordering must stop there too, use the approved
Shopify sales controls. Shopify keeps production and Preview carts and prices
separate. No D1 migration or new binding is required by PR #30.

## Acceptance and cutover

1. In a test Shopify store, mirror the catalogue, accessory variants, taxes, markets and shipping profiles. Enable a Shopify test payment option. Keep DSers and CJdropshipping auto-ordering and supplier payment disabled during tests. A Shopify checkout URL can continue to work after a storefront flag is turned off, so use test credentials and test payments in a restricted environment.
2. Map each Shopify SKU/variant to one intended supplier listing and variant, at the correct fulfillment location. Confirm inventory and tracking sync in both DSers and CJdropshipping, including mixed carts. Confirm that each test Shopify order appears once in Admin, enters only the intended app's workflow, and does not place a supplier order or charge a payment.
3. Test CAD prices at $55.00 and $77 and all 15 selections. Test no stock, partial shipments, moved inventory, Canada/US/other supported destinations, tax and shipping totals, and recovery after a declined or interrupted test payment. Confirm checkout totals with and without codes, accessory promotions and shipping thresholds. If carrying forward the legacy tracked rates, validate $10 Canada, $15 US and $22 other supported destinations and check the $100 free-shipping boundary with each intended discount rule.
4. Decide which legacy offers to carry forward. Verify `RETRO5`, the case bundle and any No Box offer in Shopify before advertising them. To honour outstanding referral vouchers, reconcile unredeemed D1 codes and issue equivalent single-use Shopify codes with approved eligibility and expiry. Track test and live redemptions in Shopify. Keep D1 voucher records intact and ensure an old code cannot also be redeemed through another checkout. The legacy D1 voucher admin manages historical records and does not issue Shopify codes.
5. Before the approved cutover, back up D1 and reconcile in-flight D1 PayPal and e-Transfer reservations in the legacy admin and payment dashboards. The three legacy write endpoints remain available during staging. Resolve outstanding payments before any later retirement. Keep the existing `DB` binding and Cloudflare Access protection for `/admin.html` and `/api/admin/*`. D1 admin and history are separate from Shopify inventory and new order management.
6. Verify branch preview configuration and the production branch in Cloudflare Pages. After approval, publish the existing products to the configured channel and deploy the reviewed branch through the normal release process with purchasing off. Reconfirm the published configuration and enable the checkout flags only after fulfillment, shipping and test checkout sign-off. Disable both flags to stop new cart activity and checkout handoffs. To pause orders from previously issued Shopify checkout links, also use the applicable Shopify-side sales controls.

References

- [Shopify Storefront API setup](https://shopify.dev/docs/storefronts/headless/building-with-the-storefront-api/getting-started)
- [Shopify Storefront API cart guide](https://shopify.dev/docs/storefronts/headless/building-with-the-storefront-api/cart/manage)
- [Shopify test orders](https://help.shopify.com/en/manual/checkout-settings/test-orders)

## Troubleshoot a Preview catalogue outage

1. Confirm the variables are on the **Preview** environment for the deployment under test. Paste the mapping as a single JSON object. Console keys use product GIDs and accessory keys use variant GIDs. Keep both purchasing flags off.
2. From a trusted shell with the same Preview credentials already loaded, run `node scripts/check-shopify.mjs`. To load a local, gitignored environment file instead, run `node --env-file=.dev.vars scripts/check-shopify.mjs`. This sends only `query PocketRetroShop { shop { name } }`, independently of catalogue mappings. It prints only sanitized diagnostics and returns a nonzero exit code on failure.
3. In the Pages dashboard, open Logs for the **new branch Preview deployment**, then request its `/api/products` once. Filter for `shopify-storefront`. During an upstream catalogue failure on a browse-only branch Preview, the Worker runs the same independent shop query, using that deployment's configured private token. The immutable URL of an older deployment will still run the older bundle.

| Log category | What to check |
| --- | --- |
| `configuration` | Inspect the named setting in Preview. Verify a bare Shopify hostname, a private Storefront secret, and valid, unique GIDs of the expected kinds. |
| `http_auth` or `graphql_auth` | Confirm the token is private Storefront, belongs to the configured store and grants the Storefront scopes above. A successful shop probe alongside a catalogue auth failure points to catalogue access or scopes. |
| `graphql` | If the shop probe succeeds, investigate the catalogue operation independently. The log intentionally excludes Shopify's raw error messages. |
| `unavailable_nodes` | Missing nodes are skipped. All drafts can produce an empty catalogue with `status: "ready"`. |
| `version_mismatch`, `http`, `http_redirect`, `invalid_response`, `network`, `timeout` | Check the served API version, HTTP status if present, Shopify connectivity and correct store hostname. Redirects are rejected before forwarding credentials. |

### Isolate Preview D1

The current `wrangler.toml` default `DB` binding names the production database. The Shopify catalogue and probe use no D1 calls. Contact and legacy admin functions can still use `DB`, so avoid exercising those flows while Preview shares production D1.

Create an empty D1 database dedicated to Preview. Apply only the repository schema and synthetic fixtures to it. Set `DB` in the Pages **Preview** environment to that database. If Wrangler configuration controls deployment bindings, declare a separate `[[env.preview.d1_databases]]` entry with binding `DB` and the new database name and ID, leaving the production binding intact. Verify the effective binding on a fresh Preview deployment before testing contact or admin. Keep Cloudflare Access protecting admin routes. Do not copy customer data or order history into Preview.

## Console-first production preparation

CJ accessories are on hold. Use only the standard and dual entries in production SHOPIFY_PRODUCT_IDS for the initial release; leave existing accessory mappings out until sourcing is verified. Do not publish products or enable either Shopify flag until the catalogue, Canadian taxes, supplier landed costs and delivery have been approved. US checkout remains blocked in Preview; do not advertise US checkout until independently verified. The existing production branch and checkout remain untouched by staging commits. Missing variant-specific photos must be obtained from the supplier; product-level fallback photos must not be presented as different colours. Cancel internal order PR-1001 in Admin and verify DSers queue and restocking before launch.

## Staged storefront release

The public catalogue lists two R36S editions. Standard uses a Single RAM configuration with three supported colours. Dual RAM offers all 12 colours. The [central catalogue](public/catalogue.js) defines supported combinations, editorial specifications and display prices, while Shopify retains its existing product and variant mappings. Supported colours describe the lineup independently of current stock. The retirement migration marks legacy Lite SKUs inactive while preserving their stock and historical references.

Set `SHOPIFY_STOREFRONT_ENABLED=true` only in a controlled Preview when validating the alternate Shopify storefront. Leave `SHOPIFY_CART_ENABLED` and `SHOPIFY_PURCHASING_ENABLED` off until the applicable acceptance checks pass. The production storefront remains in legacy mode when the storefront switch is unset. Reconcile payment and reservation records before later disabling legacy checkout. The existing legacy endpoints are preserved in this staged release.

The prior production Pages rollback reference is deployment `a0d51db7-95b4-4977-8eb8-e84c3e709908` (commit `80359bb73ad417e675ef3d5a3a121c5b5ccc26aa`). The production Pages configuration currently lists PayPal sandbox mode and no PayPal credentials or Interac recipient binding. Confirm a working production payment method before accepting a transactional release. See [the photo audit](STOREFRONT-IMAGE-AUDIT.md) for the remaining media work.

### Temporary catalogue-only production release

Until supplier inventory, checkout and fulfillment are verified, the default legacy shell is catalogue-only. The public legacy catalogue reports zero orderable stock without changing stored stock counts. Middleware rejects new legacy checkout reservations and PayPal order creation in either storefront mode; existing payment capture, admin and contact handlers remain available for reconciliation. The legacy checkout form is hidden and the storefront displays restock/contact messaging. The separate Shopify flags stay off until acceptance. Enable the Shopify storefront and purchasing only after the approved cutover checklist; do not restore legacy purchase routes as part of that cutover. No inventory or historical payment records are modified by this release.

## Meta advertising measurement

See [Meta tracking setup](META-TRACKING.md) for consent, Cloudflare D1 migrations,
shop-paid webhook verification, test mode and operations. Measurement stays
disabled until configured and explicitly enabled.

## Pixel FAQ assistant

The public FAQ page and Pixel use `public/pixel/faq-knowledge.js`. Keep the existing
Shopify and legacy policy differences in that source. Edit questions, reviewed
aliases and approved copy there. Pixel returns the stored answer verbatim.
Its matching thresholds are in `public/pixel/retrieval.js`.

Pixel runs the Apache-2.0 Xenova conversion of `all-MiniLM-L6-v2` (revision
`751bff37182d3f1213fa05d7196b954e230abad9`, q8, 22,972,370-byte ONNX file)
with Transformers.js 3.8.1. The versioned model and runtime files are served
from Pages. Each file fits the 25 MiB Pages asset limit. The worker loads
only after opening Pixel and runs single-threaded WASM. The storefront
does not send chat events to Meta. History stays in session storage.

### Update the FAQ index

Using Node 24, install the pinned build dependency into a scratch directory
and regenerate the committed index before building or deploying:

```sh
PIXEL_BUILD_DIR="$(mktemp -d)"
npm install --prefix "$PIXEL_BUILD_DIR" --no-audit --no-fund @huggingface/transformers@3.8.1
export PIXEL_TRANSFORMERS="$PIXEL_BUILD_DIR/node_modules/@huggingface/transformers/dist/transformers.node.mjs"
node scripts/generate-faq-embeddings.mjs
node scripts/evaluate-pixel-faq.mjs
node --test tests/*.mjs
```

When deploying an updated index, give it a new filename and update the worker,
generator, evaluation and tests to point to it. Bump the changed client asset
URLs in the templates and import chain. Use new versioned directories when
upgrading the model or runtime.

### Release configuration

Set `supportEmail` in `public/pixel/config.js` to the verified public support
mailbox. Verify the fallback opens a draft addressed to that mailbox. When no
address is configured, Pixel links to the existing Contact Us form. Do not
release until the public support mailbox has been confirmed. No API keys,
database changes or checkout configuration are needed.

## Holiday offer, December 2026

Everything below ends at 12:00 AM ET on January 1, 2027. The site and the
`NEWYEAR10` code switch off by themselves.

- `public/shopify-stage/offer.js` holds the code, percentage and end time.

## Free Shipping to Canada

Standard shipping is free on every Canadian order, with no minimum. Shopify's **Pocket Retro Consoles**
shipping profile charges $0 for Standard in both Canadian zones and $20 for Express. The storefront text
is in `public/shipping-policy.js`, both `store-enhancements.js` files, both `index.html` files and
`public/shopify-stage/edition-shop.js`. Change them and Shopify together.

## Protected Bundle

`gamingBundles.kit` in `public/bundle-collection.js` points to the Shopify product "Protected Bundle":
a console in any of the 12 colours, hard-shell case, black silicone cover and one tempered glass
protector. Shopify supplies its price and stock. Bella ships it as one set, so each variant must be
linked to her listing in DSers. Preview deployments use another store and cannot sell it.

## 2-Player Bundle

Two R36S Original consoles for $140 CAD. The storefront adds both consoles as normal
cart lines, so stock and fulfilment work as usual. The Shopify automatic discount
"2-Player Bundle" takes $14 off each pair, including pairs added from separate cards. It does not
combine with discount codes. If the saving changes, update the discount and
`twoPlayerSavingCents` in `public/shopify-stage/two-player-bundle.js` together.

## Direct accessories

`public/direct-accessories.js` lists accessories that CJ Dropshipping ships to the
customer. The live store loads them by product ID, so they do not need an entry in
`SHOPIFY_PRODUCT_IDS`. Shopify supplies prices, photos, options and stock, and CJ
syncs that stock. Preview deployments use another store and show none of them.

To add one, list it from CJ to Shopify with the "Pocket Retro Direct" delivery
profile, publish it to the Pocket Retro Headless channel, then add its product ID.
Set a price that covers CJ's shipping, because customers get free shipping.

## Releasing safely

Run `node scripts/stamp-assets.mjs` after changing any script or stylesheet. It sets each `?v=` to a
fingerprint of the file, and the tests fail if one is out of date. For a few minutes after a release some
Cloudflare locations still serve the previous one. `functions/_middleware.js` compares each file with its
fingerprint and never lets a mismatch be stored, and the page reloads itself up to three times if the store
did not start. Never edit a `?v=` on a script or stylesheet by hand.

## Live site UAT

`uat/` holds Playwright tests that run against the live site on GitHub Actions ("Live site UAT") after
every deploy, on demand, and three times a day when the scheduled check starts them. They cover search
metadata, cart, bundles, latency and checkout up to payment. Add a test there for each main feature you ship.
Known and fixed bugs are in `uat/BUG-LOG.md`. The tests never enter contact or payment details.

## Storefront design

The live storefront is `public/shopify-stage/index.html` with `redesign.css`, loaded last so it settles every older style. The homepage, Consoles and Gaming Bundles pages share the same sections. `pages.js` lists which sections each page shows.

- **Colours.** `looks.js` holds the swatch, background and text hue for each console colour. Choosing a colour sets `--f`, `--ink` and `--sh`, and the whole page follows. Every other neutral is a shade of navy, hue 224.
- **Console photos.** The large cut-outs live in `public/images/shell/` as `{colour}-1100.webp`, `{colour}-560.webp` and `{colour}-glass.webp`. They are separate from the photos in Shopify, so replace both when a console's look changes. Update the width in `looks.js` if the crop changes.
- **Checking a new photo.** The genuine console has nine speaker slots under the screen and three round buttons: FN above SELECT and START. Do not use a photo that shows anything else. Do not paste one photo onto another taken from a different angle: use a single shot.
- **Changing a photo or font.** Raise `photoVersion` in `looks.js` and the matching `?v=` values. Do not add a long cache rule for `/images` in `_headers`: right after a release Cloudflare can answer for a new photo with the homepage, and the rule would store that.
- **Text written into the page.** The price ($77) and the offer line are in `index.html` so they appear at once. The price updates from Shopify. Tests check both against `catalogue.js` and `offer.js`.
- **Real or fake.** The comparison follows R36S community guides. Check it against a current unit when a new batch arrives.
- **Fonts.** Anybody, Hanken Grotesk and JetBrains Mono are served from `public/fonts/` under the SIL Open Font License.
