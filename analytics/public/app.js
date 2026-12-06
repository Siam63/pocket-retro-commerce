import { initializeWorkspace } from "./workspace.js";

const $ = id => document.getElementById(id);
const clock = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", dateStyle: "medium", timeStyle: "short" });
const currency = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
const percent = new Intl.NumberFormat("en-CA", { style: "percent", maximumFractionDigits: 1 });
const number = new Intl.NumberFormat("en-CA");
const cad = n => n == null ? "Unavailable" : currency.format(n / 100);
const pretty = n => n == null ? "Unavailable" : number.format(n);
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date());
const sources = { sales:"Shopify sales",inventory:"Shopify inventory",traffic:"Cloudflare traffic",finance:"Financial ledger" };
const lastSuccess = new Map();
const channels = { facebook: "Facebook Marketplace", ebay: "eBay", direct: "Direct" };
const types = { sale: "Sale", expense: "Expense", cost: "Unit cost", target: "Revenue target", tax: "Taxable supplies" };
let period = "today";
let sequence = 0;
let older = null;
let reversal = null;
let ledgerSequence = 0;

function el(tag, value = "", cls = "") {
  const node = document.createElement(tag);
  node.textContent = value;
  if (cls) node.className = cls;
  return node;
}

function metric(label, value, detail) {
  const node = el("article", "", "metric");
  node.append(el("small", label), el("strong", value));
  if (detail) node.append(el("small", detail));
  return node;
}

function list(id, headers, data, empty = "Unavailable") {
  const target = $(id);
  target.replaceChildren();
  if (!data?.length) {
    target.append(el("p", empty));
    return;
  }
  const table = el("table");
  const header = table.createTHead().insertRow();
  for (const label of headers) {
    const th = el("th", label);
    th.scope = "col";
    header.append(th);
  }
  const body = table.createTBody();
  for (const values of data) {
    const row = body.insertRow();
    values.forEach((value, index) => {
      const cell = row.insertCell();
      cell.dataset.label = headers[index];
      cell.append(value instanceof Node ? value : String(value));
    });
  }
  target.append(table);
}

async function request(path, body) {
  const options = body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {};
  const res = await fetch(path, { ...options, cache: "no-store" });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw Error(data?.error || "Request failed. Check your connection and Access session.");
  return data;
}

function render(data) {
  const s = data.sales.data;
  const t = data.traffic.data;
  const stock = data.inventory.data;
  const finance = data.finance.data;
  const f = finance?.current;
  list("health",["Source","Status","Last successful refresh"],Object.entries(sources).map(([key,label]) => {
    const ready = data[key].status === "ready";
    if (ready) lastSuccess.set(key,clock.format(new Date(data.updatedAt)));
    const partial = key === "sales" && s?.partialHistory || key === "traffic" && t?.partial || key === "finance" && f?.revenue == null;
    return [label,ready ? partial ? "Partial coverage" : "Ready" : "Unavailable",lastSuccess.get(key) || "None this session"];
  }));
  $("metrics").replaceChildren(
    metric("Merchandise revenue", cad(f?.revenue), f?.revenue == null ? "Requires Shopify line-item coverage" : "Shopify and manual sales · before tax"),
    metric("Gross margin", f?.margin == null ? "Unavailable" : percent.format(f.margin), f?.unknownCostUnits ? pretty(f.unknownCostUnits) + " units missing a cost" : "Merchandise revenue less recorded COGS"),
    metric("Gross profit", cad(f?.grossProfit)),
    metric("Contribution profit", cad(f?.contributionProfit), "After recorded order costs"),
    metric("Profit after recorded costs", cad(f?.recordedProfit), "Includes recorded fees, shipping and expenses"),
    metric("Manual sales", cad(f?.manualRevenue), pretty(f?.manualOrders) + " recorded transactions")
  );
  $("sales-note").textContent = s?.partialHistory ?
    "Shopify history is partial for this range. Totals below cover accessible orders only." :
    "Order-date totals include tax and shipping. Refunds are lifetime totals for included orders.";
  list("sales", ["Measure", "Value"], s && [
    ["Current order total",cad(s.revenue)], ["Merchandise subtotal",cad(s.subtotal)], ["Tax included",cad(s.tax)],
    ["Refunds",cad(s.refunds)], ["Orders",pretty(s.orders)], ["Awaiting fulfillment",pretty(s.pending)]
  ]);
  const chart = $("chart");
  chart.replaceChildren();
  if (s?.daily.length) {
    const max = Math.max(1, ...s.daily.map(([, amount]) => amount));
    const trend = el("details");
    trend.append(el("summary", "View daily Shopify order totals"));
    for (const [day, cents] of [...s.daily].reverse()) {
      const row = el("div", "", "chart-row");
      const bar = el("meter");
      bar.min = 0;
      bar.max = max;
      bar.value = Math.max(0,cents);
      bar.setAttribute("aria-label", day + " order totals");
      row.append(el("span", day), bar, el("strong", cad(cents)));
      trend.append(row);
    }
    chart.append(trend);
  }
  const target = finance?.target;
  const previous = finance?.previous;
  const delta = f?.revenue != null && previous?.revenue != null ? f.revenue - previous.revenue : null;
  list("targets", ["Measure", "Value"], finance && [
    ["Monthly target", target?.cents != null ? cad(target.cents) : "Set a target in the ledger"],
    ["Month to date", cad(target?.actual)],
    ["Target progress", target?.actual != null && target.cents > 0 ? percent.format(target.actual / target.cents) : "Unavailable"],
    ["Prior full period (" + previous.start + " to " + previous.end + ")", cad(previous.revenue)],
    ["Change vs. prior full period", cad(delta)],
    ["Current reporting period", data.range.start.slice(0,10) + " to " + clock.format(new Date(data.range.end))],
    ["Combined Shopify coverage", (f.revenue == null ? "Current unavailable" : "Current ready") + " · " + (previous.revenue == null ? "Prior unavailable" : "Prior ready")],
    ["Operating expenses", cad(f.expenses)], ["Recorded fees and shipping",cad(f.directCosts)],
    ...Object.entries(f.channels).map(([channel,cents]) => [channels[channel],cad(cents)])
  ]);
  list("traffic", ["Measure", "Value"], t && [
    ["Estimated visits",pretty(t.visits)], ["HTTP requests",pretty(t.requests)],
    [t.partial ? "Partial coverage" : "Coverage", clock.format(new Date(t.start)) + " – " + clock.format(new Date(t.end))]
  ]);
  list("inventory", ["Variant", "Local", "Status", "DSers", "Committed", "Incoming", "Local value"],
    stock && [...stock].sort((a,b) => (a.local ?? Infinity) - (b.local ?? Infinity)).map(v => {
      const state = v.stockState || (v.local == null ? "Unknown" : v.local <= 0 ? "Out of stock" : v.local <= 2 ? "Low stock" : "In stock");
      return [v.name + " · " + (v.sku || "No SKU") + " · " + v.status, pretty(v.local),
        el("span",state,v.local != null && v.local <= 2 ? "warning" : ""),pretty(v.supplier),pretty(v.committed),pretty(v.incoming),cad(v.valuation)];
    }), stock ? "No console variants" : "Unavailable");
  const columns = ["Units","Revenue","COGS","Gross profit","Contribution","Missing cost units"];
  const breakdown = entry => [pretty(entry.units),cad(entry.cents),cad(entry.cogs),cad(entry.grossProfit),cad(entry.contributionProfit),pretty(entry.missingCostUnits)];
  list("products",["Product",...columns],f?.products.map(p => [
    p.name === p.sku || !p.sku ? p.name : p.name + " · " + p.sku,...breakdown(p)
  ]),f ? "No recorded product sales" : "Unavailable");
  list("channel-breakdown",["Channel",...columns],f?.channelBreakdown?.map(entry => [
    channels[entry.channel] || "Shopify",...breakdown(entry)
  ]),f?.channelBreakdown ? "No recorded sales" : "Unavailable");
  if (f?.revenue === null) $("products").prepend(el("p","Shopify product coverage unavailable. Showing manual sales."));
  const tax = finance?.tax;
  list("tax", ["Quarter beginning", "Recorded through", "Taxable supplies"], tax?.quarters.map(q => [q.start,q.recordedThrough || "Missing",cad(q.cents)]));
  if (tax) $("tax").prepend(el("p", tax.status + " · Previous four completed quarters " + cad(tax.priorFour) + " · Four quarters including current " + cad(tax.includingCurrent) + " · Threshold " + cad(tax.threshold), "callout"));
}

async function refresh() {
  const id = ++sequence;
  $("status").textContent = "Refreshing…";
  try {
    const data = await request("/api/overview?period=" + period);
    if (id !== sequence) return;
    render(data);
    const missing = ["sales","inventory","traffic","finance"].filter(source => data[source].status !== "ready");
    $("status").textContent = "Updated " + clock.format(new Date(data.updatedAt)) +
      (missing.length ? " · Unavailable: " + missing.join(", ") : "");
  } catch (error) {
    if (id === sequence) {
      $("status").textContent = "Refresh failed. Any displayed figures are from the last successful refresh.";
      list("health",["Source","Status","Last successful refresh"],Object.entries(sources).map(([key,label]) =>
        [label,"Refresh failed",lastSuccess.get(key) || "None this session"]));
    }
  }
}

function input(label, name, options = {}) {
  const wrapper = el("label", label);
  const control = el(options.choices ? "select" : "input");
  control.name = name;
  control.required = true;
  if (options.choices) {
    for (const [value,text] of Object.entries(options.choices)) {
      const option = el("option",text);
      option.value = value;
      control.append(option);
    }
  } else {
    control.type = options.type || "text";
    control.maxLength = 100;
    if (options.type === "number") {
      control.min = options.min ?? 0;
      control.max = options.max ?? 99999999.99;
      control.step = options.step || "0.01";
    }
    control.value = options.value ?? "";
  }
  wrapper.append(control);
  return wrapper;
}

function action(label, callback) {
  const button = el("button",label);
  button.type = "button";
  button.onclick = callback;
  return button;
}

function configureEntry() {
  const kind = $("entry").elements.kind.value;
  const fields = $("fields");
  const day = kind === "target" ? today().slice(0,7) + "-01" : today();
  fields.replaceChildren(input(kind === "target" ? "First day of target month" : kind === "cost" ? "Effective date" : kind === "tax" ? "Quarter snapshot through" : "Transaction date", "day", { type:"date", value:day }));
  const amountLabel = { sale:"Merchandise total before tax", expense:"Operating expense", cost:"Landed cost per unit", target:"Monthly merchandise target", tax:"Cumulative taxable supplies" };
  fields.append(input(amountLabel[kind] + " (CAD)", "amount", { type:"number" }));
  if (kind === "cost") fields.append(input("SKU","sku"));
  if (kind === "expense") fields.append(input("Receipt reference","reference"),input("Expense category","category"));
  if (kind !== "sale") return;
  fields.append(input("Channel","channel",{ choices:channels }),input("Order or receipt reference","reference"),
    input("Tax collected (CAD)","tax",{ type:"number",value:0 }),input("Fees and shipping paid (CAD)","directCosts",{ type:"number",value:0 }));
  const items = el("fieldset","","items");
  items.append(el("legend","Products"));
  function addLine() {
    if (items.querySelectorAll(".item").length >= 30) return;
    const row = el("div","","item");
    row.append(input("SKU","itemSku"),input("Units","quantity",{ type:"number",step:"1",min:1,max:1000,value:1 }),
      input("Line total (CAD)","itemAmount",{ type:"number" }),action("Remove",() => {
        if (items.querySelectorAll(".item").length > 1) row.remove();
      }));
    items.insertBefore(row,add);
  }
  const add = action("Add product",addLine);
  items.append(add);
  addLine();
  fields.append(items);
}

async function loadLedger(append = false) {
  const seq = ++ledgerSequence;
  const endpoint = append && older ? "/api/ledger?before=" + older : "/api/ledger";
  $("older").disabled = true;
  try {
    const { rows, next } = await request(endpoint);
    if (seq !== ledgerSequence) return;
    older = next;
    if (!append) $("ledger").replaceChildren();
    if (!rows.length) $("ledger").append(el("p","No ledger entries yet."));
    for (const row of rows) {
      const article = el("article","","audit");
      const description = el("div");
      description.append(el("strong", types[row.kind] + " · " + (channels[row.scope] || row.scope)),
        el("small", row.day + " · " + row.reference + " · Recorded " + clock.format(new Date(row.recorded_at))));
      if (row.payload.reason) description.append(el("small", "Reversed entry #" + row.reversal_of + " · " + row.payload.reason));
      if (row.payload.category) description.append(el("small", row.payload.category));
      if (row.payload.items) description.append(el("small", row.payload.items.map(item => item.quantity + " × " + item.sku + " (" + cad(item.cents) + ")").join(", ") +
        " · Tax " + cad(row.payload.tax) + " · Fees and shipping " + cad(row.payload.directCosts)));
      article.append(description,el("strong",row.reversal_of ? "Reversal" : cad(row.cents)));
      if (row.reversed) article.append(el("span","Reversed"));
      if (!row.reversed && !row.reversal_of) article.append(action("Reverse",() => {
        reversal = row.id;
        $("reverse").hidden = false;
        $("audit-status").textContent = "Reversing entry #" + row.id + " · " + row.reference;
        $("reverse").elements.reason.focus();
      }));
      $("ledger").append(article);
    }
    $("older").hidden = !next;
  } catch (error) {
    if (seq === ledgerSequence) $("audit-status").textContent = error.message;
  } finally {
    if (seq === ledgerSequence) $("older").disabled = false;
  }
}

async function submit(form, status, operation, message) {
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  $(status).textContent = "Saving…";
  try {
    await operation();
    $(status).textContent = message;
    await Promise.all([refresh(),loadLedger()]);
  } catch (error) {
    $(status).textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

$("entry").elements.kind.onchange = configureEntry;
$("entry").onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  const body = Object.fromEntries(new FormData(form));
  if (body.kind === "sale") {
    body.items = Array.from(form.querySelectorAll(".item"),row => ({
      sku: row.querySelector('[name="itemSku"]').value,
      quantity: row.querySelector('[name="quantity"]').value,
      amount: row.querySelector('[name="itemAmount"]').value
    }));
    for (const key of ["itemSku","quantity","itemAmount"]) delete body[key];
  }
  submit(form,"entry-status",async () => {
    await request("/api/ledger",body);
    configureEntry();
  },"Entry recorded.");
};
$("reverse").onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  submit(form,"audit-status",async () => {
    await request("/api/ledger/reverse",{ id:reversal,reason:form.elements.reason.value });
    form.reset();
    form.hidden = true;
    reversal = null;
  },"Reversal recorded.");
};
$("cancel-reverse").onclick = () => {
  $("reverse").hidden = true;
  $("reverse").reset();
  $("audit-status").textContent = "";
  reversal = null;
};
$("older").onclick = () => loadLedger(true);
document.querySelectorAll("[data-period]").forEach(button => button.onclick = () => {
  period = button.dataset.period;
  document.querySelectorAll("[data-period]").forEach(option => option.setAttribute("aria-pressed",String(option === button)));
  refresh();
});
$("refresh").onclick = refresh;
configureEntry();
initializeWorkspace({ $,el,input,action,request,list,cad,pretty,today,clock,refresh,loadLedger,configureEntry,period:()=>period });
refresh();
loadLedger();
setInterval(() => { if (!document.hidden) refresh(); }, 60000);

async function loadRestockDemand() {
  try {
    const data = await request("/api/restock-demand");
    const groups = { LITE: "Lite", STD: "Standard", DUAL: "Dual RAM" };
    list("restock-totals", ["Measure", "Total"], [
      ["Unique waiting customers", pretty(data.customers)], ["Active subscriptions", pretty(data.subscriptions)],
      ["Requested units", pretty(data.units)], ["Potential merchandise value", cad(data.potentialCents)],
      ["Queued", pretty(data.queued)], ["Sent", pretty(data.sent)], ["Failed or uncertain", pretty(data.failed)],
    ]);
    list("restock-variants", ["Edition", "Colour SKU", "Active subscriptions", "Requested units", "Potential CAD"],
      data.byVariant.map(row => {
        const [, , edition, colour] = row.sku.split("-");
        return [groups[edition], colour + " · " + row.sku, pretty(row.subscriptions), pretty(row.units), cad(row.potentialCents)];
      }), "No active requests");
    $("restock-status").textContent = "Updated " + new Date().toLocaleTimeString();
  } catch {
    $("restock-status").textContent = "Restock demand is unavailable.";
    $("restock-totals").replaceChildren();
    $("restock-variants").replaceChildren();
  }
}
$("restock-refresh").onclick = loadRestockDemand;
loadRestockDemand();
