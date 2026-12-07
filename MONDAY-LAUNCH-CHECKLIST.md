# Pocket Retro Monday launch checklist

Target decision date is Monday, December 7, 2026. The date is internal. Customer-facing pages do not promise a restock date.

## Confirmed baseline

- Production is a catalogue-only Cloudflare Pages storefront. New legacy order reservations and PayPal creation are blocked. Existing payment capture and historical admin routes are retained behind their existing controls.
- Production Shopify Admin has all 18 variants below in draft, with CAD base currency and verified list prices. The approved labels are Standard Edition **Best Value** and Dual RAM Edition **Fan Favourite**.
- A separate Shopify preview shop has all 18 variants active. RETRO5 is an active $5 CAD code in that shop, with no total usage limit and no per-customer restriction. This does not establish production discount parity.
- Development is `pocket-retro-preview.myshopify.com` (Partner development, CAD). Production is `3hny9f-0h.myshopify.com` (CAD).
- Production's General and Pocket Retro Consoles profiles both show $12 Canadian standard, $15 US standard and free Canadian standard at $100 CAD. Other production profiles include a global $0 rate and a Canada-only free tracked rate. Confirm product and fulfillment-location assignments before publishing or offering those rates.
- The prior production storefront acceptance covered Pages deployment `c13f88ed-fd58-4eba-ae1b-5abcc932e24a` at commit `36f6cd5`. Live home and contact routes returned 200, cart returned 404, and a malformed same-origin contact POST returned 400. All 24 storefront regression tests passed.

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

- The storefront shows original exterior references for 14 configurations. Lite and Standard share the original Vanta Black, Frost White and Amethyst Purple assets following exterior confirmation. Dual RAM Solar Orange uses the original orange reference and rejects the mismatched Standard Shopify alt text. Dual RAM Sunburst Yellow, Rose Pink, Pure White and Transparent Red show branded pending-photo swatches until suitable photos are approved.
- [ ] Obtain verified exterior photos or confirm the existing references for the four pending colours and Dual RAM Solar Orange. Confirm edition, shell finish, colour and usage rights. Keep illustrative labels in place until each matching replacement is verified.
- [ ] Follow the source, responsive derivative, edition mapping and Shopify alt text procedure in [the storefront image audit](STOREFRONT-IMAGE-AUDIT.md).

## Reconcile inventory and DSers

- [ ] Export the Shopify SKU, location and stock snapshot. Compare available and committed counts against physical stock, supplier-confirmed quantities, open orders and in-flight legacy reservations. Record variances before changing any quantities. Keep internal orders out of operating figures.
- [ ] In DSers, verify one explicit variant mapping for each approved SKU and the intended fulfillment location. Compare option labels, shipping country and carrier. Keep auto-ordering and supplier payments disabled. Leave unconfirmed accessories and CJ publication out of launch.
- [ ] Reconcile D1 orders, referral vouchers and payments separately. Back up the storefront D1 database privately. Verify already-created payment capture and admin read access. Do not import or overwrite legacy financial or voucher data during publication.

## Isolated checkout acceptance

### Verified manually on December 5, 2026

- Authenticated Cloudflare Preview access succeeded. The Shopify Storefront API returned all 18 approved variants with the correct CAD edition prices: Lite $44.99, Standard $54.99 and Dual RAM $64.99.
- Native Shopify cart creation and quantity updates worked. RETRO5 applied a $5 CAD discount and persisted through hosted checkout.
- Switching the development store from Markets-based shipping management to traditional shipping profiles resolved US availability for the tested Standard variant. Canadian standard shipping was $12 CAD and US standard shipping was $15 CAD.
- Successful and declined test payments were verified. Shopify created three development test orders, and order confirmation emails arrived. No real payments were processed.

| Development test order | Simulated total |
| --- | ---: |
| TEST-1001 | $66.99 CAD |
| TEST-1002 | $64.99 CAD |
| TEST-1003 | $76.99 CAD |
| **Total** | **$208.97 CAD** |

- TEST-1003 was manually fulfilled from Shop location. Shopify automatically archived the fulfilled order, and the shipping confirmation email arrived. The development store had neither DSers nor CJdropshipping installed.

### Remaining acceptance requirements

- [ ] Read back the current development Canadian free-shipping minimum. The earlier Admin readback showed $75 CAD. Configure the approved $100 CAD minimum if still needed, then verify hosted shipping immediately below and at $100 with and without RETRO5. Use $104.99 and $105.00 pre-discount carts with RETRO5 if eligible cart totals allow it.
- [ ] Verify shipping for the remaining editions and approved destinations from the supplier-confirmed fulfillment location. Check an unsupported destination and out-of-stock behaviour. The US result above covers one Standard variant.
- [ ] Verify hosted tax totals against the approved CA and US business settings before enabling any collection. Check cart removal and recovery from an interrupted checkout or network failure.
- [ ] Verify accessory bundle eligibility after accessory availability and mapping are confirmed. Reconcile outstanding referral vouchers and test single-use equivalents. Test consent-aware abandoned checkout recovery in development.
- [ ] After supplier and SKU mapping sign-off, validate automated fulfillment and supplier tracking synchronization separately. Confirm the carrier, tracking updates and shipping notifications. Keep supplier auto-ordering and payments disabled until approved.
- [ ] Production payments and production BI order synchronization still require acceptance. Keep production purchasing disabled until sign-off. Use approved genuine production records for BI verification when available.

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

## Variant-specific restock demand

- Collect only new, explicit variant opt-ins. Keep manual and automatic dispatch off until supplier verification, checkout acceptance, approved sender identification, and controlled email delivery and cancellation are verified.
- [ ] Confirm exact release SKUs, physical/supplier quantities, location and market coverage, and the verified product photos. Keep supplier auto-ordering and supplier payments disabled.
- [ ] Approve the email provider, DNS, sender address and scoped permissions. Verify the Shopify webhook, a scheduled SKU sweep, and provider acceptance in an isolated test before turning on dispatch.
- Diagnose retries, review protected admin records and keep potential demand separate from revenue. See [the restock operations guide](RESTOCK-NOTIFICATIONS.md) for the migration, endpoints, flags and emergency controls.

## Daily operations

Check contact inbox and confirmed availability; reply only to the requested inquiry. Reconcile new Shopify orders, payments and fulfillment exceptions, supplier allocations and tracking. Compare physical and committed stock by SKU, check refunds and outstanding vouchers, and review BI source health. Record any rate, inventory or payment changes and keep configuration evidence with the release record.

References: [Shopify test orders](https://help.shopify.com/en/manual/checkout-settings/test-orders/processing-test-order), [Shopify product and variant publishing](https://shopify.dev/docs/apps/build/sales-channels/product-publishing), [Shopify abandoned checkout recovery](https://help.shopify.com/en/manual/promoting-marketing/create-marketing/abandoned-checkouts).

## Controlled production checkout

- The private route is limited to Standard Edition · Vanta Black, SKU `PR-R36S-STD-BLACK`. It requires the main Pages deployment and `SHOPIFY_PURCHASING_ENABLED=false`. The regular cart and checkout switches remain independent.
- Before enabling, verify the Shopify publication list contains only Pocket Retro Headless. Confirm the exact Alibaba supplier variant, stock and Canadian shipping in DSers, and confirm that the DSers fulfillment location has the CAD 12.00 Canadian Standard rate.
- Apply `migrations/0003_private_checkout.sql` before activation. Generate a random 32-byte invitation as lowercase hex. Store only its SHA-256 hex digest in the encrypted `PRIVATE_CHECKOUT_INVITE_HASH` binding. Set `PRIVATE_CHECKOUT_EXPIRES_AT` to a Unix timestamp within one hour and set `PRIVATE_CHECKOUT_ENABLED=true` on the approved production deployment. Share the raw value privately as the fragment of `https://shoppocketretro.com/private-checkout.html#<invitation>`.
- For immediate revocation before Shopify handoff, insert the known invitation digest into `private_checkout_sessions` with `session_hash` equal to `revoked:<digest>`, `expires_at=0` and `handed_off=1`. On conflict of `invitation_hash`, update `handed_off=1`. Disable `PRIVATE_CHECKOUT_ENABLED` for the next deployment. After handoff, the tester must keep the Shopify link private and leave quantity at one.
- The tester compares the actual Shopify CAD total, confirms the Canadian address and completes payment on their own device. Match the paid Shopify order number and SKU in DSers, check the supplier offer and shipping before ordering, and verify tracking and the shipping notification after fulfillment.
