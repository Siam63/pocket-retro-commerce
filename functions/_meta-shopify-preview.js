import {catalogue,parseProductMappings,shopifyConfig,shopQuery,storefront} from "./_shopify.js";

export const capiPreviewOrigin = "https://feature-meta-pixel-capi.pocket-retro-commerce.pages.dev";
export const capiPreviewShop = "pocket-retro-preview.myshopify.com";

// The fixed alias and Pages branch identity cover both review deployment URLs.
export function isCheckoutReviewPreview(request, env) {
  const url = new URL(request.url);
  return url.hostname === "codex-shopify-cart-readine.pocket-retro-commerce.pages.dev" ||
    (env.CF_PAGES_BRANCH === "codex/shopify-cart-readiness" &&
      url.hostname.endsWith(".pocket-retro-commerce.pages.dev"));
}

export async function inspectCapiPreviewShop(request,env) {
  const config=shopifyConfig(env,request);
  const summary={
    storeMatches:env.SHOPIFY_STORE_DOMAIN?.trim().toLowerCase()===capiPreviewShop,
    privateTokenConfigured:Boolean(env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN?.trim()),
    storefrontEnabled:env.SHOPIFY_STOREFRONT_ENABLED==="true",
    cartEnabled:env.SHOPIFY_CART_ENABLED==="true",
    purchasingEnabled:env.SHOPIFY_PURCHASING_ENABLED==="true",
    webhookSigningSecretConfigured:Boolean(env.META_SHOPIFY_WEBHOOK_SECRET?.trim()),
    shopifyTestPayments:"requires_shopify_admin_verification",
  };
  if (!summary.storeMatches || !config) return {...summary,status:"check_preview_store_and_token"};
  let mappings;
  try { mappings=parseProductMappings(env.SHOPIFY_PRODUCT_IDS); }
  catch { return {...summary,status:"invalid_product_mappings"}; }
  const mappingStatus=Object.keys(mappings).map(key=>({key,visible:0}));
  try {
    const identity=await storefront(config,request,shopQuery,{});
    if (!identity.shop?.name) return {...summary,status:"storefront_identity_unavailable",mappings:mappingStatus};
    const products=await catalogue(config,env,request);
    for (const row of mappingStatus) row.visible=products.filter(item=>item.edition===row.key || item.accessory===row.key).length;
    return {...summary,status:products.length ? "catalogue_verified" : "no_published_mapped_products",mappings:mappingStatus};
  } catch { return {...summary,status:"storefront_verification_failed",mappings:mappingStatus}; }
}
