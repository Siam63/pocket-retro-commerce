const section = document.querySelector("#pr-meta-admin");
const get = selector => section.querySelector(selector);
const status = get("[data-meta-status]");
let sequence = 0;
const reasons={
  accepted:"Accepted by Meta",network_timeout:"Network timeout",network_failure:"Network request failed",
  transport_invocation:"Worker transport invocation failed",meta_authentication:"Meta authentication or permission error",
  meta_rate_limit:"Meta rate limit",meta_unavailable:"Meta server error",meta_unacknowledged:"Meta did not acknowledge the event",
  runtime_redirect_mode:"Redirect mode unsupported by the Worker",upstream_redirect:"Unexpected Meta redirect",
  dns_failure:"DNS lookup failed",tls_failure:"TLS handshake failed",connection_failure:"Connection failed",
  runtime_request_failure:"Worker request construction failed",https_response:"HTTPS connection established",
  token_format:"Invalid secret format",invalid_response:"Invalid Meta response",meta_rejected:"Meta rejected the event",invalid_event:"Invalid queued event",
};

function write(selector, pairs, tag = "li") {
  const nodes = pairs.map(([label,value])=>{
    const node=document.createElement(tag);
    if (tag==="div") {
      for (const [type,text] of [["dt",label],["dd",value]]) {
        const child=document.createElement(type);
        child.textContent=text;
        node.append(child);
      }
    } else node.textContent=label+" · "+value;
    return node;
  });
  get(selector).replaceChildren(...nodes);
}

async function refresh() {
  const current=++sequence;
  status.textContent="Loading measurement…";
  try {
    const path="/api/admin/meta?period="+encodeURIComponent(get("[data-period]").value);
    const response=await fetch(path,{cache:"no-store"});
    const result=await response.json();
    if (current!==sequence) return;
    if (!response.ok) throw Error(result.error || "Measurement is unavailable.");
    const count=name=>result.metrics.filter(row=>row.name===name).reduce((sum,row)=>sum+row.events,0);
    const sessions=result.metrics.find(row=>row.name==="PageView")?.sessions || 0;
    const orders=count("Purchase");
    const revenue=result.metrics.filter(row=>row.name==="Purchase"&&row.currency)
      .map(row=>new Intl.NumberFormat("en-CA",{style:"currency",currency:row.currency}).format(row.attributed_cents/100)).join(" + ");
    write("[data-meta-metrics]",[
      ["Consented sessions",sessions],["Product views",count("ViewContent")],["Add to cart",count("AddToCart")],
      ["Checkout initiations",count("InitiateCheckout")],["Confirmed attributed-scope purchases",orders],
      ["Orders per consented session",sessions ? (orders/sessions*100).toFixed(2)+"%" : "—"],
      ["First-party attributed revenue",revenue || "—"],
    ],"div");
    write("[data-meta-traffic]",result.traffic.map(row=>[[row.source,row.campaign].filter(Boolean).join(" / "),row.views+" page views"]));
    write("[data-meta-delivery]",result.delivery.map(row=>[(row.test ? "Test / " : "")+row.state,
      row.events+" events, "+row.attempts+" delivery attempts"]));
    const queue=result.queue;
    get("[data-meta-queue]").textContent=queue.eligible+" eligible now. Next scheduled retry "+
      (queue.next_retry ? new Date(queue.next_retry*1000).toLocaleString() : "—")+".";
    write("[data-meta-diagnostics]",result.diagnostics.map(row=>[
      (row.test ? "Test / " : "")+(reasons[row.reason] || "Unknown result"),
      [row.attempts+" attempts", row.http_status!=null ? "HTTP "+row.http_status : "",
        row.meta_code!=null ? "Meta code "+row.meta_code : "", row.meta_subcode!=null ? "subcode "+row.meta_subcode : "",
        row.retryable ? "retry scheduled" : ""].filter(Boolean).join(" · "),
    ]));
    status.textContent=result.enabled ? "Tracking configuration is active." : "Tracking is disabled.";
    for (const button of section.querySelectorAll("[data-meta-retry],[data-meta-retry-one]")) button.disabled=!result.enabled;
  } catch (error) { if (current===sequence) status.textContent=error.message; }
}
get("[data-period]").addEventListener("change",refresh);
async function retry(limit) {
  const buttons=section.querySelectorAll("[data-meta-retry],[data-meta-retry-one]");
  for (const button of buttons) button.disabled=true;
  const status=get("[data-meta-retry-status]");
  status.textContent="Processing eligible events…";
  try {
    const response=await fetch("/api/admin/meta",{method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({limit})});
    if (!response.headers.get("content-type")?.includes("application/json")) throw Error("Admin access is required.");
    const result=await response.json();
    if (!response.ok) throw Error(result.error || "Retry request failed (HTTP "+response.status+").");
    status.textContent="Processed "+result.processed+" · delivered "+result.delivered+
      " · retry scheduled "+result.pending+" · failed "+result.failed+" · skipped "+result.skipped;
    await refresh();
  } catch (error) {
    status.textContent=error.message;
    for (const button of buttons) button.disabled=false;
  }
}
get("[data-meta-retry]").addEventListener("click",()=>retry(8));
get("[data-meta-retry-one]").addEventListener("click",()=>retry(1));
get("[data-meta-probe]").addEventListener("click",async event=>{
  const button=event.currentTarget;
  const output=get("[data-meta-probe-status]");
  button.disabled=true;
  output.textContent="Checking Meta HTTPS without credentials…";
  try {
    const response=await fetch("/api/admin/meta",{method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({action:"probe"})});
    const result=await response.json();
    if (!response.ok) throw Error(result.error || "Probe failed.");
    output.textContent=[
      reasons[result.reason] || "Unknown result",
      result.http ? "Meta HTTP "+result.http : "No HTTP response",
      result.errorRedirectMode ? "Worker supports redirect:error" : "Worker rejects redirect:error",
    ].join(" · ");
  } catch (error) { output.textContent=error.message; }
  finally { button.disabled=false; }
});
if (location.hostname==="feature-meta-pixel-capi.pocket-retro-commerce.pages.dev") {
  const button=get("[data-meta-shopify]");
  button.hidden=false;
  button.addEventListener("click",async()=>{
    button.disabled=true;
    const output=get("[data-meta-shopify-status]");
    output.textContent="Checking the test storefront…";
    try {
      const response=await fetch("/api/admin/meta",{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({action:"shopify-preview"})});
      const result=await response.json();
      if (!response.ok) throw Error("Preview verification is unavailable.");
      const labels={
        catalogue_verified:"Test storefront credentials and mapped products verified",
        no_published_mapped_products:"Test storefront authenticated. No mapped products are published.",
        check_preview_store_and_token:"Check the Preview store domain and private Storefront token",
        invalid_product_mappings:"Preview product mappings are invalid",
        storefront_identity_unavailable:"Test storefront identity could not be verified",
        storefront_verification_failed:"Shopify rejected the verification or could not be reached",
      };
      output.textContent=[labels[result.status],
        ...(result.mappings || []).map(row=>row.key+" "+row.visible+" visible"),
        "Storefront "+(result.storefrontEnabled?"on":"off"),
        "Cart "+(result.cartEnabled?"on":"off"),
        "Checkout "+(result.purchasingEnabled?"on":"off"),
        "Webhook signing secret "+(result.webhookSigningSecretConfigured?"configured":"missing"),
        "Verify test payments in Shopify Admin",
      ].join(" · ");
    } catch (error) { output.textContent=error.message; }
    finally { button.disabled=false; }
  });
}
refresh();
