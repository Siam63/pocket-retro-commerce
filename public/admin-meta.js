const section = document.querySelector("#pr-meta-admin");
const get = selector => section.querySelector(selector);
const status = get("[data-meta-status]");
let sequence = 0;
const reasons={
  accepted:"Accepted by Meta",network_timeout:"Network timeout",network_failure:"Network request failed",
  transport_invocation:"Worker transport invocation failed",meta_authentication:"Meta authentication or permission error",
  meta_rate_limit:"Meta rate limit",meta_unavailable:"Meta server error",meta_unacknowledged:"Meta did not acknowledge the event",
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
refresh();
