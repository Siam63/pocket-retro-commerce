# Pocket Retro Monday launch checklist

Target decision date is Monday, December 7, 2026. The date is internal. Customer-facing pages do not promise a restock date.

## Confirmed baseline

- Production is a catalogue-only Cloudflare Pages storefront. New legacy order reservations and PayPal creation are blocked. Existing payment capture and historical admin routes are retained behind their existing controls.
- Production Shopify Admin has all 18 variants below in draft, with CAD base currency and verified list prices. The approved labels are Standard Edition **Best Value** and Dual RAM Edition **Fan Favourite**.
- A separate Shopify preview shop has all 18 variants active. RETRO5 is an active $5 CAD code in that shop, with no total usage limit and no per-customer restriction. This does not establish production discount parity.
- Development is `pocket-retro-preview.myshopify.com` (Partner development, CAD). Production is `3hny9f-0h.myshopify.com` (CAD). All 18 development console variants use the General profile. Canada has $12 standard and $20 express, and the US has $15 standard. The development free standard rate still starts at $75 CAD. Shopify Admin GraphQL rejected the targeted condition update, and a readback confirmed the rule was unchanged.
- Production's General and Pocket Retro Consoles profiles both show $12 Canadian standard, $15 US standard and free Canadian standard at $100 CAD. Other production profiles include a global $0 rate and a Canada-only free tracked rate. Confirm product and fulfillment-location assignments before publishing or offering those rates. No production Shopify settings changed.
- The development Admin shows active Canada and US markets and all three console products published to Pocket Retro Preview Headless. The tokenless Shopify probe returned HTTP 400 with `Online Store channel is locked`. The protected Cloudflare Preview returned HTTP 302 for anonymous catalogue and cart requests. A private-token request through authenticated Preview is still required to establish effective storefront authentication and eligibility.
- Cloudflare Pages reports a successful production deployment `c13f88ed-fd58-4eba-ae1b-5abcc932e24a` at main commit `36f6cd5`. Live home and contact routes returned 200, cart returned 404, and a malformed same-origin contact POST returned 400 without submitting an inquiry. The 24 storefront regression tests passed. Hosted checkout was not exercised.
- Repo fixtures cover Storefront catalogue sanitization, cart creation and line changes, discounts, out-of-stock and unavailable responses, and checkout handoff gates. Legacy D1 tests cover voucher and free-shipping math. Hosted payments and notifications require separate acceptance.

## Confirm with Bella before launch

- [ ] Match every SKU to the supplier's exact listing and option ID. Confirm model, exterior colour, packaging and storage. Obtain evidence before changing hardware claims.
- [ ] Confirm ship-from locations, availability by variant, landed costs, Canada/US service, rates, fulfilment and delivery estimates, and supported tracking carriers.
- [ ] Verify warranty, returns address and process, and the remedy for damage or a wrong variant. Confirm supplier processing deadlines and partial shipments.
- [ ] Confirm the exact photo assignments and rights to use them. Ask for the seven missing views and clarification on Solar Orange.

## Approved SKU and colour matrix

| Edition | Colour | Shopify SKU | CAD |
| --- | --- | --- | ---: |
| Standard Edition | Frost White | `PR-R36S-STD-WHITE` | $54.99 |
| Standard Edition | Amethyst Purple | `PR-R36S-STD-PURPLE` | $54.99 |
| Standard Edition | Vanta Black | `PR-R36S-STD-BLACK` | $54.99 |
| Dual RAM Edition | Sapphire Blue | `PR-R36S-DUAL-BLUE` | $64.99 |
| Dual RAM Edition | Emerald Green | `PR-R36S-DUAL-GREEN` | $64.99 |
| Dual RAM Edition | Frost White | `PR-R36S-DUAL-WHITE` | $64.99 |
| Dual RAM Edition | Amethyst Purple | `PR-R36S-DUAL-PURPLE` | $64.99 |
| Dual RAM Edition | Vanta Black | `PR-R36S-DUAL-BLACK` | $64.99 |
| Dual RAM Edition | Volcanic Red | `PR-R36S-DUAL-RED` | $64.99 |
| Dual RAM Edition | Lake Blue | `PR-R36S-DUAL-LAKEBLUE` | $64.99 |
| Dual RAM Edition | Sunburst Yellow | `PR-R36S-DUAL-YELLOW` | $64.99 |
| Dual RAM Edition | Rose Pink | `PR-R36S-DUAL-PINK` | $64.99 |
| Dual RAM Edition | Solar Orange | `PR-R36S-DUAL-ORANGE` | $64.99 |
| Dual RAM Edition | Pure White | `PR-R36S-DUAL-PUREWHITE` | $64.99 |
| Dual RAM Edition | Transparent Red | `PR-R36S-DUAL-TRANSRED` | $64.99 |
| Lite Edition | Vanta Black | `PR-R36S-LITE-BLACK` | $44.99 |
| Lite Edition | Frost White | `PR-R36S-LITE-WHITE` | $44.99 |
| Lite Edition | Amethyst Purple | `PR-R36S-LITE-PURPLE` | $44.99 |

## Photos and replacement procedure

- [ ] Supply Lite Vanta Black, Frost White and Amethyst Purple. Supply Dual RAM Sunburst Yellow, Rose Pink, Pure White and Transparent Red. Confirm or replace the Dual RAM Solar Orange asset, which is labelled for Standard in Shopify. Keep Frost White separate from Pure White and Volcanic Red separate from Transparent Red.
- [ ] Keep the unaltered source photo and confirm SKU and colour against the physical unit. Use consistent lighting and a neutral or transparent product background. Keep customer and lifestyle imagery separate.
- [ ] Export width variants at 480 and 960 pixels, preserving aspect ratio and alpha. Match existing WebP settings at quality 88 or compare the derivative visually before using a different setting. Add the source under `public/images/`, the two derivatives under `public/images/responsive/`, and the exact filename in `public/catalogue.js`. Keep Lite placeholders until edition-specific photos are verified, and map verified Lite assets explicitly by edition.
- [ ] Assign media to the exact Shopify variant and set its alt text to the verified edition and colour. Audit the CDN response and the image name shown in Preview. Compare both viewport sizes and the intended model. See [the image audit](STOREFRONT-IMAGE-AUDIT.md).

## Reconcile inventory and DSers

- [ ] Export the Shopify SKU, location and stock snapshot. Compare available and committed counts against physical stock, supplier-confirmed quantities, open orders and in-flight legacy reservations. Record variances before changing any quantities. Keep internal orders out of operating figures.
- [ ] In DSers, verify one explicit variant mapping for each approved SKU and the intended fulfillment location. Compare option labels, shipping country and carrier. Keep auto-ordering and supplier payments disabled. Leave unconfirmed accessories and CJ publication out of launch.
- [ ] Reconcile D1 orders, referral vouchers and payments separately. Back up the storefront D1 database privately. Verify already-created payment capture and admin read access. Do not import or overwrite legacy financial or voucher data during publication.

## Isolated checkout acceptance

The follow-up Admin readback on the development shop still showed Canadian free standard shipping starting at $75 CAD. Canadian standard remained $12 CAD and US standard remained $15 CAD. Browser access was unavailable during the authentication handoff, so no hosted checkout or payment was submitted. Tax totals, order creation and notification delivery remain unverified.

- [ ] Confirm the Access-protected Preview points to the separate test Shopify shop and Preview D1. Verify the exact domain out of band because the runtime secret is masked in Cloudflare. Confirm the test gateway and disable supplier automation before creating a test order. Use only test payment details and controlled inboxes.
- [ ] Validate CAD prices and supported variant selection, cart add/update/remove, out-of-stock rejection, reloading, and recovery from transient network failures. Verify RETRO5 and eligible accessory bundles. Reconcile outstanding referral vouchers and test single-use equivalents before promising compatibility.
- [ ] In the development Admin's Shipping and delivery settings, change only the Canadian free rate minimum to $100 CAD. Read back the rule and verify $12 Canadian and $15 US standard rates. Test Canadian and US hosted addresses and an unsupported destination. Compare eligible Canadian merchandise subtotals immediately below and at $100 both with and without RETRO5. Where suitable cart totals are available, check a $104.99 and a $105.00 pre-discount subtotal with RETRO5. Record the shipping quotes and currency that Shopify actually returns. Confirm the intended supplier location serves the selected SKU before calling the US issue fixed.
- [ ] Check Lite ($44.99), Standard ($54.99) and Dual RAM ($64.99) individually through the authenticated Preview storefront. Verify that the existing private token resolves the development shop and returns the published variants. Preserve Shopify's development-store password protection and Cloudflare Access.
- [ ] Verify tax settings against the approved business configuration and obtain approval before enabling collection. Confirm displayed shipping, discounts, taxes and total at Shopify's hosted checkout.
- [ ] Run simulated approved and rejected payments, interrupted checkout recovery and a successful test order. Verify the order appears once in test Admin, with no live charge, supplier order or supplier payment. Check confirmation email, consent-aware recovery, and shipment/tracking notifications using controlled recipients. Validate read-only BI from approved existing records, with no fabricated production orders.

## Production publication and switches

Keep these production Pages settings off or unset until final sign-off. Use the exact string `true` only for an approved step.

| Setting | Pre-launch | After acceptance |
| --- | --- | --- |
| `SHOPIFY_STOREFRONT_ENABLED` | Off or unset | Enable Shopify storefront shell only after catalogue and checkout acceptance |
| `SHOPIFY_CART_ENABLED` | Off | Enable for approved products |
| `SHOPIFY_PURCHASING_ENABLED` | Off | Enable only for the final activation |
| `SHOPIFY_STORE_DOMAIN` | Production Shopify domain | Confirm it remains the production domain |
| `SHOPIFY_STOREFRONT_PRIVATE_TOKEN` | Encrypted Pages secret | Verify read-product and checkout scopes without logging it |
| `SHOPIFY_PRODUCT_IDS` | Verified production mapping, kept inactive | Verify approved console mappings; omit unresolved accessories |
| `SHOPIFY_CHECKOUT_HOST` | Leave unset unless needed | Set the verified exact hostname if Shopify returns a different one |

- [ ] Approve SKU availability and intentionally activate/publish only the verified items to the intended Headless sales channel and markets. Verify storefront GraphQL sees only the intended variants, from the intended shop. Check tracked inventory and oversell policy. Leave legacy reservation routes blocked.
- [ ] Record the current Git SHA and Cloudflare Pages deployment ID. Verify rollback authorization and the environment settings used to redeploy. Deploy with purchasing off and check the approved catalogue, errors, Cloudflare Access and historical admin. Apply final switches only after the sign-off checklist is complete.
- [ ] After activation, read catalogue and inspect checkout URLs and totals without placing a synthetic production order. Verify mobile and desktop, SKU availability, cart, protected admin and BI source health. Monitor real order creation and notifications with operations.

## Disable purchasing and roll back

- Set production `SHOPIFY_PURCHASING_ENABLED=false` and `SHOPIFY_CART_ENABLED=false`, redeploy the approved Pages release and verify a new hosted checkout URL cannot be issued. If needed, set `SHOPIFY_STOREFRONT_ENABLED=false` and redeploy to restore the catalogue-only shell.
- Previously issued Shopify checkout URLs may continue to work. Use approved Shopify-side publication or sales-channel controls to stop new purchases from those links and coordinate in-flight orders. Keep supplier auto-ordering off.
- Roll back to the recorded known-good Pages deployment if required. Verify flags and Access after rollback. Keep the current production DB binding, preserve payment history and do not roll back data merely to roll back code.

## Daily operations

Check contact inbox and confirmed availability; reply only to the requested inquiry. Reconcile new Shopify orders, payments and fulfillment exceptions, supplier allocations and tracking. Compare physical and committed stock by SKU, check refunds and outstanding vouchers, and review BI source health. Record any rate, inventory or payment changes and keep configuration evidence with the release record.

References: [Shopify test orders](https://help.shopify.com/en/manual/checkout-settings/test-orders/processing-test-order), [Shopify product and variant publishing](https://shopify.dev/docs/apps/build/sales-channels/product-publishing), [Shopify abandoned checkout recovery](https://help.shopify.com/en/manual/promoting-marketing/create-marketing/abandoned-checkouts).
