const origin = "https://shoppocketretro.com";
const pages = {
  "/": ["Pocket Retro | Genuine R36S Original in Canada", "Shop the genuine R36S Original Dual RAM handheld in 12 colours. Free Shipping to Canada."],
  "/consoles": ["R36S Original | Pocket Retro", "Shop the genuine R36S Original Dual RAM handheld in 12 colours."],
  "/gaming-bundles": ["Gaming Bundles | Pocket Retro", "Get two genuine Dual RAM R36S consoles for $149.99 CAD in any two colours, or the Protected Bundle with a case, cover and tempered glass."],
  "/accessories": ["Gaming Accessories | Pocket Retro", "Shop R36S cases, controller and headset stands, a desk mat and Switch cases. Free tracked shipping in Canada."],
  "/gallery": ["R36S Photo Gallery | Pocket Retro", "Browse R36S console colour references and lifestyle photography."],
  "/reviews": ["Customer Reviews | Pocket Retro", "Read Pocket Retro customer reviews and browse their photos."],
  "/faq": ["R36S Frequently Asked Questions | Pocket Retro", "Find answers about R36S editions, shipping, warranties and accessories."],
  "/shipping-returns": ["Shipping and Returns | Pocket Retro", "Find Pocket Retro shipping, returns and hardware warranty information."],
  "/contact": ["Contact and Restock Inquiries | Pocket Retro", "Ask Pocket Retro about R36S availability or get help with an existing order."],
  "/about": ["About Pocket Retro", "Learn about Pocket Retro, a Canadian retro handheld and accessories business."],
  "/checkout": ["Online Ordering Paused | Pocket Retro", "Browse the Pocket Retro catalogue and ask about restock availability."],
};

const openCheckout = ["Your Cart | Pocket Retro", "Review your Pocket Retro cart and continue to secure Shopify checkout."];

export function storefrontMetadata(response, pathname, shopifyEnabled = false) {
  if (!response.ok || !response.headers.get("Content-Type")?.includes("text/html")) return response;
  const page = pathname === "/index.html" ? "/" : pathname;
  const [title,description] = page === "/checkout" && shopifyEnabled ? openCheckout : pages[page] || pages["/"];
  const canonical = origin+(page === "/checkout" ? "/" : page);
  const content = value => ({element:element=>element.setAttribute("content",value)});
  if (page === "/checkout") response.headers.set("X-Robots-Tag","noindex");
  return new HTMLRewriter()
    .on("title",{element:element=>element.setInnerContent(title)})
    .on('meta[name="description"]',content(description))
    .on('meta[property="og:title"]',content(title))
    .on('meta[property="og:description"]',content(description))
    .on('meta[property="og:url"]',content(canonical))
    .on('link[rel="canonical"]',{element:element=>element.setAttribute("href",canonical)})
    .transform(response);
}
