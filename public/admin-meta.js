const section = document.querySelector("#pr-meta-admin");
const get = selector => section.querySelector(selector);
const status = get("[data-meta-status]");
let sequence = 0;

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
    write("[data-meta-delivery]",result.delivery.map(row=>[(row.test ? "Test / " : "")+row.state,row.events]));
    status.textContent=result.enabled ? "Tracking configuration is active." : "Tracking is disabled.";
    get("[data-meta-retry]").disabled=!result.enabled;
  } catch (error) { if (current===sequence) status.textContent=error.message; }
}
get("[data-period]").addEventListener("change",refresh);
get("[data-meta-retry]").addEventListener("click",async event=>{
  const button=event.currentTarget;
  button.disabled=true;
  try {
    const response=await fetch("/api/admin/meta",{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
    if (!response.ok) throw Error();
    await refresh();
  } catch { status.textContent="Unable to process retries."; button.disabled=false; }
});
refresh();
