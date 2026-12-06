# Storefront image audit

The catalogue and Shopify storefront use the same edition and colour mapping in `public/catalogue.js`. Lite and Standard always use the same three local assets because the storefront owner confirmed their exteriors are identical. For Dual RAM, a Shopify variant image takes priority only when its alt text identifies the exact edition and colour. When that image is missing, invalid or fails to load, the website uses the mapped local reference. Product-level fallback photos with a different label are rejected.

## Local references by variant

Paths below are relative to `public/images/`. An existing exterior reference is an original storefront asset whose rendition was kept intact. Supplier confirmation of the exact exterior remains pending.

| Edition | Colour | File | Classification |
| --- | --- | --- | --- |
| Lite | Vanta Black | `r36s-transparent-black.png` | Shared Lite and Standard exterior reference |
| Lite | Frost White | `r36s-solid-white.png` | Shared Lite and Standard exterior reference |
| Lite | Amethyst Purple | `r36s-transparent-purple.png` | Shared Lite and Standard exterior reference |
| Standard | Vanta Black | `r36s-transparent-black.png` | Existing exterior reference |
| Standard | Frost White | `r36s-solid-white.png` | Existing exterior reference |
| Standard | Amethyst Purple | `r36s-transparent-purple.png` | Existing exterior reference |
| Dual RAM | Vanta Black | `r36s-transparent-black.png` | Existing shared exterior reference |
| Dual RAM | Frost White | `r36s-solid-white.png` | Existing shared exterior reference |
| Dual RAM | Amethyst Purple | `r36s-transparent-purple.png` | Existing shared exterior reference |
| Dual RAM | Sapphire Blue | `r36s-transparent-blue.png` | Existing exterior reference |
| Dual RAM | Emerald Green | `r36s-transparent-green.png` | Existing exterior reference |
| Dual RAM | Volcanic Red | `r36s-transparent-red.png` | Existing exterior reference |
| Dual RAM | Lake Blue | `r36s-lake-blue-64gb.png` | Existing exterior reference |
| Dual RAM | Sunburst Yellow | Pending | Colour swatch only; no approved exterior image |
| Dual RAM | Rose Pink | Pending | Colour swatch only; no approved exterior image |
| Dual RAM | Solar Orange | `r36s-transparent-orange.webp` | Existing illustrative reference; mismatched Standard Shopify label rejected |
| Dual RAM | Pure White | Pending | Colour swatch only; no approved exterior image |
| Dual RAM | Transparent Red | Pending | Colour swatch only; no approved exterior image |

The production hotfix removed the four recoloured WebP masters and their responsive derivatives. The pending variants show a branded swatch without a substitute console, including when an unreviewed Shopify image is present. Existing lifestyle and customer-review photographs remain separate from variant assignments. No new supplier-confirmed variant photos were added. The earlier Shopify CDN audit returned HTTP 200 for all 29 inspected images, including accessory media. HTTP success alone does not confirm an edition or colour assignment.

## Replace an illustrative asset

1. Record Bella's approval for the physical SKU, exact colour, materials and photo rights. Check Frost White against Pure White and Volcanic Red against Transparent Red. Confirm Solar Orange applies to Dual RAM.
2. Keep the original file. Add a SKU-specific source under `public/images/`; maintain the original aspect ratio, alpha and front/rear composition. Generate WebPs of exactly 480 and 960 pixels wide at about quality 88 without cropping. Store both in `public/images/responsive/` as `<source-stem>-480.webp` and `<source-stem>-960.webp`.
3. Change only the matching edition and colour entry in `public/catalogue.js`. Give a newly verified Lite image its own entry, even when another edition has the same colour. Remove that colour from the pending-photo list or provisional classification only after the matching image is verified.
4. In Shopify Admin, assign the media to the exact variant and set alt text to `R36S <Edition> - <Colour>`. Check both the variant assignment and the CDN response. Keep drafts and purchasing settings at their separately approved states.
5. Verify the selector, gallery and cart thumbnail in Preview, including a failed CDN response using a fixture. Run the regression suite before releasing the replacement.
