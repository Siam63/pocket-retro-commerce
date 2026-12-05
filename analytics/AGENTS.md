# Pocket Retro Business Intelligence

Work on codex/business-intelligence-dashboard inside analytics/ only. Never merge to main or deploy the storefront. The independent pocket-retro-bi Worker serves analytics.shoppocketretro.com and its own static assets.

## Security

Every route requires the owner’s Cloudflare Access JWT, verified against the team JWKS with RS256, audience, issuer, identity and validity checks. Keep workers.dev and preview URLs disabled. Finance writes also require a same-origin JSON request. Keep all API credentials and the owner email in Worker secrets or ignored local environment files. Never log tokens, identities, upstream response bodies or financial payloads. Shopify uses read-only Admin queries. Cloudflare Analytics uses zone analytics read only.

## Development and release

1. Run npm test from analytics/ and validate the local D1 migrations.
2. Review the diff and verify it is confined to analytics/.
3. Obtain explicit approval for production deployment, destructive operations and paid provisioning.
4. Bind only the dedicated BI database. Apply migrations before releasing the Worker using the release script documented in README.md.
5. Verify the unauthenticated Access gate, then sign in as the owner and check Shopify, traffic coverage and D1 source status. Inspect only redacted source failure codes when diagnosing upstream errors.

Use integer CAD cents and Toronto reporting dates. Preserve source coverage and missing-cost indicators. Keep finance records append-only, with unique references, actor attribution and timestamps.
