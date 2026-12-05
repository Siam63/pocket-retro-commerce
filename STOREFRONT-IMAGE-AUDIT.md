# Storefront photo audit

Shopify Admin shows 18 console variants across three draft editions. The shop currency is CAD, and the variant list prices are $44.99 for Lite, $54.99 for Standard, and $64.99 for Dual RAM. Draft status does not establish storefront availability, inventory or supplier fulfilment.

| Edition | Supply or replace manually |
| --- | --- |
| Lite | Supply separate, verified exterior photos for Vanta Black, Frost White and Amethyst Purple. |
| Standard | All three colours have assigned photos. Black, Frost White and Purple are byte-identical to files assigned to Dual RAM. Keep these as colour references unless you can verify edition-specific exterior differences. |
| Dual RAM | Supply Sunburst Yellow, Rose Pink, Pure White and Transparent Red. Replace the Solar Orange variant assignment with a verified Dual RAM listing photo or confirm the existing exterior reference and correct its Standard Edition metadata. |

- All 29 Shopify CDN images returned HTTP 200. The ten accessory products had media assigned to all their variants. The CJ draft accessories remain outside the initial Shopify launch.
- The 43 original local image files contained no byte-identical duplicates. All raster files decoded. The transparent packshots are visually distinct from the opaque lifestyle and customer-review photos and should retain separate roles. Keep Frost White separate from Pure White, and Volcanic Red separate from Transparent Red.
- The new edition selector uses existing exterior colour references where verified, with a text placeholder otherwise. It does not reuse the Standard or Dual RAM photos for Lite. Existing originals and gallery and review photography are retained.
- The responsive WebP derivatives serve smaller images for the edition panel and branding. Source photos were resized without recolouring or changing the backgrounds.
