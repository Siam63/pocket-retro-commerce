# Pocket Retro Commerce

Pocket Retro's custom Cloudflare Pages storefront uses Shopify Storefront API 2026-04 for published catalogue items and cart operations. Shopify hosts checkout and records successful purchases in Shopify Orders. The existing D1 binding backs the historical admin, referrals and contact records.

## Local verification

Use Node.js 22 or newer. Run `node --test` for the mocked Shopify and legacy pricing suites. Run `npx wrangler pages functions build --outdir /tmp/pocket-retro-pages` to compile the Pages Functions. For a local browse-only preview, use `npx wrangler pages dev public` with local D1 and no Shopify credentials. The console selector, gallery and accessory descriptions are available before Shopify is configured.

## Shopify and Cloudflare configuration

In Shopify, use the Headless sales channel to create a storefront and obtain its **private Storefront API access token**. Grant `unauthenticated_read_product_listings`, `unauthenticated_read_checkouts` and `unauthenticated_write_checkouts` for this integration. The implementation uses `ProductVariant.availableForSale` and does not need inventory quantities, Admin API tokens, customer access scopes or Shopify order-write scopes.

Set the following independently for Cloudflare Pages Preview and Production. Use an isolated, access-restricted preview with a test Shopify store for checkout acceptance. Local secrets can go in a gitignored `.dev.vars` file.

| Setting | Value |
| --- | --- |
| `SHOPIFY_STORE_DOMAIN` | Production store is `3hny9f-0h.myshopify.com`. Use the corresponding test store for checkout acceptance. |
| `SHOPIFY_STOREFRONT_PRIVATE_TOKEN` | **Pages runtime secret.** Keep the value out of Git, front-end bundles, analytics and logs. |
| `SHOPIFY_PRODUCT_IDS` | JSON object mapping console edition keys to existing Shopify product GIDs and accessory keys to individual Shopify variant GIDs. See below. |
| `SHOPIFY_CHECKOUT_HOST` | Optional exact hostname from Shopify's returned checkout URL if it differs from the store domain. Set the Shopify-hosted checkout hostname, without a scheme or path. |
| `SHOPIFY_CART_ENABLED` | Defaults off. Set to the exact string `true` to allow carts on the approved environment. |
| `SHOPIFY_PURCHASING_ENABLED` | Defaults off. Both flags must be `true` for the server to return a hosted checkout URL. Keep this off on public environments until approval and acceptance testing are complete. |

Production ID mapping verified against the connected Shopify Admin (use test IDs for staging)

```json
{
  "lite": "gid://shopify/Product/16008281358581",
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

Use the three existing draft products. Verify 3 Lite, 3 Standard and 12 Dual RAM variants with a `Color` or `Colour` option whose values match [the storefront labels](public/catalogue.js), ignoring case. Keep Frost White and Pure White distinct, and Volcanic Red and Transparent Red distinct. For each variant verify the actual photo, Shopify SKU, price in the Canadian market, and availability. The 18 draft options and their CAD list prices were verified in Admin. The Storefront API can verify availability once they are published. The storefront omits ambiguous colour mappings and prices Shopify returns in a currency other than CAD. It shows planned edition pricing until Shopify has a published CAD price for the edition. Review draft Shopify product titles, descriptions, images and other sales channels for unsupported storage and game claims before publication.

Map existing accessory listings or approved equivalents using the keys `silicone-case`, `screen-protectors-2`, `sd-card-reader`, `tempered-glass-2pack`, `hard-shell-case-only`, `sd-tf-card-holder` and `bundle`. Unmapped or unpublished accessories remain browsable with purchasing disabled. The console selector can add the mapped case and protector set in the same Shopify cart mutation. Configure any bundle savings or product promotions in Shopify before advertising them.

Products must be active and published to the storefront's Shopify sales channel before they can be purchased. Production publication, inventory changes and deployment require explicit approval.

## Acceptance and cutover

1. In a test Shopify store, mirror the catalogue, accessory variants, taxes, markets and shipping profiles. Enable a Shopify test payment option. Keep DSers and CJdropshipping auto-ordering and supplier payment disabled during tests. A Shopify checkout URL can continue to work after a storefront flag is turned off, so use test credentials and test payments in a restricted environment.
2. Map each Shopify SKU/variant to one intended supplier listing and variant, at the correct fulfillment location. Confirm inventory and tracking sync in both DSers and CJdropshipping, including mixed carts. Confirm that each test Shopify order appears once in Admin, enters only the intended app's workflow, and does not place a supplier order or charge a payment.
3. Test CAD prices at $44.99, $54.99 and $64.99 and all 18 selections. Test no stock, partial shipments, moved inventory, Canada/US/other supported destinations, tax and shipping totals, and recovery after a declined or interrupted test payment. Confirm checkout totals with and without codes, accessory promotions and shipping thresholds. If carrying forward the legacy tracked rates, validate $10 Canada, $15 US and $22 other supported destinations and check the $100 free-shipping boundary with each intended discount rule.
4. Decide which legacy offers to carry forward. Verify `RETRO5`, the case bundle and any No Box offer in Shopify before advertising them. To honour outstanding referral vouchers, reconcile unredeemed D1 codes and issue equivalent single-use Shopify codes with approved eligibility and expiry. Track test and live redemptions in Shopify. Keep D1 voucher records intact and ensure an old code cannot also be redeemed through another checkout. The legacy D1 voucher admin manages historical records and does not issue Shopify codes.
5. Before the approved cutover, back up D1 and reconcile in-flight D1 PayPal and e-Transfer reservations in the legacy admin and payment dashboards. The three legacy write endpoints return HTTP 410 in this branch, so resolve outstanding payments before cutover. Keep the existing `DB` binding and Cloudflare Access protection for `/admin.html` and `/api/admin/*`. D1 admin and history are separate from Shopify inventory and new order management.
6. Verify branch preview configuration and the production branch in Cloudflare Pages. After approval, publish the existing products to the configured channel and deploy the reviewed branch through the normal release process with purchasing off. Reconfirm the published configuration and enable the checkout flags only after fulfillment, shipping and test checkout sign-off. Disable both flags to stop new cart activity and checkout handoffs. To pause orders from previously issued Shopify checkout links, also use the applicable Shopify-side sales controls.

References

- [Shopify Storefront API setup](https://shopify.dev/docs/storefronts/headless/building-with-the-storefront-api/getting-started)
- [Shopify Storefront API cart guide](https://shopify.dev/docs/storefronts/headless/building-with-the-storefront-api/cart/manage)
- [Shopify test orders](https://help.shopify.com/en/manual/checkout-settings/test-orders)
