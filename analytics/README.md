# Pocket Retro BI

The private Worker at analytics.shoppocketretro.com serves the dashboard and its APIs. Cloudflare Access protects the custom domain and the Worker independently verifies the owner's JWT. See AGENTS.md for scope and security rules.

## Local validation

Use Node.js 24 and run `npm test` within analytics/. Run `bash scripts/deploy.sh --check` to test, apply the migration to local D1 and build a Wrangler dry run. Local D1 state and secret files are ignored by Git. The checked-in UUID is a local placeholder.

## Production release

With explicit production approval, provision or identify the D1 database named `pocket-retro-bi-finance` in the BI Worker's account. Confirm the database UUID and account before deployment. Keep Access configured and public Worker routes disabled. Store ACCESS_EMAIL, SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET and CF_ANALYTICS_TOKEN using Worker secrets. The Shopify installation requires read_orders, read_products, read_inventory and read_locations, plus approved read_all_orders for reporting beyond default order history. The Cloudflare token needs zone Analytics read access.

Set `BI_D1_DATABASE_ID` to the verified UUID and `BI_DEPLOY_APPROVED=yes` after approval, then run `bash scripts/deploy.sh --production`. The script runs local checks, applies remote migrations, then deploys the BI Worker only. Verify the unauthenticated redirect, then open the dashboard in the authorized Access session. Confirm the overview's traffic source is ready with a valid coverage window, Shopify sales and inventory load, and the finance ledger is available. Wrangler tail diagnostics use fixed codes. Avoid putting session JWTs, secrets or production financial data in terminal output.

## Reporting definitions

- Shopify order cards show current order values grouped by Toronto order date. Refunds are lifetime totals for those orders. Cancelled and internal orders are excluded. The profit and product reports use retained units and after-discount merchandise subtotals before tax. Shopify history outside the approved order window, oversized orders or upstream failures can make the combined report unavailable.
- Record Facebook Marketplace, eBay and direct sales here when they do not already exist as Shopify orders. Use stable order or receipt references. Reversal entries preserve the original and a reason. Use a new reference when replacing a reversed sale or expense. Enter historical landed unit costs by SKU and effective date. Costs apply retrospectively on the corresponding sale dates. Enter expenses beyond per-sale fees and shipping without duplicating those costs.
- Gross profit and margin use merchandise revenue less historical COGS. Profit after recorded costs additionally subtracts recorded fees, shipping and expenses. Capture Shopify fees and shipping costs as operating expenses when applicable. These reports exclude cash flow, tax liabilities and unrecorded costs.
- Low stock uses local Shopify availability and a threshold of two. Supplier allocations and committed quantities are separate. Manual sales never update Shopify.
- Monthly targets use merchandise revenue. Historical comparisons show the prior full calendar period alongside the current period to date.
- Storefront edge traffic is estimated. Cloudflare dataset limits can shorten the selected range. The dashboard displays actual query coverage.
- GST/HST screening uses owner-entered, reconciled cumulative quarterly totals across all channels and relevant associates. Enter quarter-end snapshots for completed quarters and an up-to-date snapshot for the current quarter. Missing coverage is surfaced. Follow CRA rules for determining which supplies count and when registration is required.

## BI 2.1 workflows

- Settings includes CSV templates, column mapping, server-side validation, confirmation, and import audit history. A batch is committed in full or rejected. Sales imports check matching Shopify order identifiers and fail closed without Shopify `read_all_orders` access or complete lookup coverage. Use the original marketplace reference. An order entered in Shopify under a different reference cannot be matched reliably.
- Purchases track one SKU per reference in CAD, USD, EUR, or GBP. Enter CAD shipping and duties, and CAD per invoice currency unit. Receipt confirmation records the entire purchase quantity. Reverse an incorrect receipt and the corresponding purchase, then enter a replacement with a new reference. Valuation uses weighted-average cost from recorded receipts and local Shopify availability. Missing coverage or ambiguous SKUs are shown as unavailable. This is a stock estimate, and the receipt history does not establish accounting inventory balances.
- Financial reports and CSV downloads use the selected Toronto period. Shopify contribution profit reflects recorded costs only. Missing history or unit costs prevent an all-channel profit figure. Last successful integration refresh timestamps are held in memory for the current session.
