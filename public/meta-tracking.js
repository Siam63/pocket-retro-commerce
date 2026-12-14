const endpoint = "/api/meta/track";
const preference = "pr-advertising";
const pendingWithdrawal = "pr-advertising-withdrawal";
const paths = new Set(["/", "/consoles", "/accessories", "/compare-editions",
  "/gallery", "/faq", "/reviews", "/shipping-returns", "/contact", "/about", "/checkout"]);
const campaignKeys = ["utm_source","utm_medium","utm_campaign","utm_content","utm_term","fbclid"];
const landing = new URLSearchParams(location.search);
let active = false;
let initialized = false;
let pixelEnabled = false;
let lastPage = "";
let lastContent = "";
let generation = 0;
let preferenceWrite = Promise.resolve();

function settings() {
  try { return localStorage.getItem(preference); } catch { return null; }
}

function withdrawalPending() {
  try { return localStorage.getItem(pendingWithdrawal) === "pending"; } catch { return false; }
}

function post(input) {
  return fetch(endpoint,{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify(input),cache:"no-store",keepalive:true});
}

function browserCookie(name) {
  return document.cookie.split("; ").find(entry=>entry.startsWith(name+"="))?.slice(name.length+1);
}

function attribution() {
  const data = Object.fromEntries(campaignKeys.flatMap(key=>landing.has(key) ? [[key,landing.get(key)?.slice(0,256)]] : []));
  try {
    const hostname = new URL(document.referrer).hostname;
    if (/(^|\.)facebook\.com$/.test(hostname)) data.referral="facebook";
    if (/(^|\.)instagram\.com$/.test(hostname)) data.referral="instagram";
  } catch {}
  return {...data,fbp:browserCookie("_fbp"),fbc:browserCookie("_fbc")};
}

function pixelSafe() {
  if (location.search || location.hash) return false;
  try {
    const ref = new URL(document.referrer);
    return !ref.search && !ref.hash && (ref.origin === location.origin ? paths.has(ref.pathname) : ref.pathname === "/");
  } catch { return !document.referrer; }
}

function initializePixel(id) {
  if (initialized || !pixelSafe() || window.fbq) return;
  const fbq = function(...args) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  };
  fbq.push=fbq;
  fbq.queue=[];
  fbq.loaded=true;
  fbq.version="2.0";
  window.fbq=window._fbq=fbq;
  fbq("consent","grant");
  fbq("set","autoConfig",false,id);
  fbq("init",id);
  const script=document.createElement("script");
  script.async=true;
  script.src="https://connect.facebook.net/en_US/fbevents.js";
  script.referrerPolicy="no-referrer";
  document.head.append(script);
  initialized=true;
}

function visitId() {
  try {
    const previous=JSON.parse(sessionStorage.getItem("pr-meta-visit") || "null");
    const time=Date.now();
    const id=previous && time-previous.time<30*60*1000 ? previous.id : crypto.randomUUID();
    sessionStorage.setItem("pr-meta-visit",JSON.stringify({id,time}));
    return id;
  } catch { return undefined; }
}

export function trackMeta(name,data={}) {
  const path=location.pathname.replace(/\/$/,"") || "/";
  if (!active || settings()!=="accept" || !paths.has(path)) return;
  const id=crypto.randomUUID();
  if (pixelEnabled && initialized && pixelSafe()) {
    window.fbq(name==="RemoveFromCart" ? "trackCustom" : "track",name,data,{eventID:id});
  }
  post({action:"event",name,id,path,data,visit:visitId(),fbp:browserCookie("_fbp"),fbc:browserCookie("_fbc")}).catch(()=>{});
  return id;
}

function pageView() {
  const path=location.pathname.replace(/\/$/,"") || "/";
  if (lastPage===path) return;
  if (trackMeta("PageView")) { lastPage=path; lastContent=""; }
}

export function trackSelectedConsole(data) {
  const key=data?.contents?.[0]?.id;
  if (key && lastContent!==key && trackMeta("ViewContent",data)) lastContent=key;
}

function observeProduct() {
  const image=document.querySelector("#pr-ed-image");
  const panel=document.querySelector("#pr-edition-shop");
  if (!image || !panel || !panel.getClientRects().length ||
      !["/","/consoles"].includes(location.pathname.replace(/\/$/,"") || "/")) return;
  const id=image.dataset.metaProduct;
  const cents=Number(image.dataset.metaPrice);
  if (!id) return;
  trackSelectedConsole({contents:[{id,quantity:1}],content_ids:[id],content_type:"product",
    content_name:image.dataset.metaName, ...(image.dataset.metaPrice && Number.isFinite(cents) ?
      {currency:"CAD",value:cents/100} : {})});
}

function observePage() {
  pageView();
  observeProduct();
}

async function setConsent(accept) {
  const current=++generation;
  active=false;
  pixelEnabled=false;
  lastPage=lastContent="";
  try {
    localStorage.setItem(preference,accept ? "accept" : "reject");
    if (!accept) localStorage.setItem(pendingWithdrawal,"pending");
  } catch {}
  if (!accept) {
    try { sessionStorage.removeItem("pr-meta-visit"); } catch {}
    if (initialized) window.fbq("consent","revoke");
    for (const key of ["_fbp","_fbc"]) {
      document.cookie=key+"=; Path=/; Max-Age=0; Secure";
      document.cookie=key+"=; Path=/; Max-Age=0; Secure; Domain="+location.hostname;
    }
  }
  const write=preferenceWrite.catch(()=>{}).then(async()=>{
    const response=await post({action:"consent",accept,...(accept ? {attribution:attribution()} : {})});
    if (!response.ok) throw Error("Preference service unavailable");
    const data=await response.json();
    if (current===generation && (!accept || data.active)) {
      try { localStorage.removeItem(pendingWithdrawal); } catch {}
    }
    if (current!==generation || !accept || !data.active || settings()!=="accept") return;
    active=true;
    pixelEnabled=!data.test;
    if (pixelEnabled) {
      initializePixel(data.pixel);
      if (initialized) window.fbq("consent","grant");
    }
    observePage();
  });
  preferenceWrite=write;
  return write;
}

async function install() {
  const link=document.querySelector("[data-meta-preferences]");
  if (!link) return;
  let enabled=false;
  try { enabled=(await (await fetch(endpoint,{cache:"no-store"})).json()).enabled===true; } catch {}
  if (!enabled && settings()!=="accept" && !withdrawalPending()) return;
  link.hidden=false;
  const dialog=document.createElement("dialog");
  dialog.className="pr-meta-dialog";
  dialog.setAttribute("aria-labelledby","pr-meta-title");
  dialog.innerHTML=`<h2 id="pr-meta-title">Advertising cookies</h2>
    <p>Allow Pocket Retro to measure advertising and share consented activity with Meta. Your choice does not affect shopping.</p>
    <a href="/privacy.html">Read the advertising privacy notice</a>
    <div class="pr-meta-actions"><button type="button" data-choice="accept">Accept</button>
    <button type="button" data-choice="reject">Reject</button></div><p data-status role="status"></p>`;
  document.body.append(dialog);
  link.addEventListener("click",()=>dialog.showModal());
  const banner=document.createElement("aside");
  banner.className="pr-meta-banner";
  banner.hidden=Boolean(settings()) || !enabled;
  banner.innerHTML=`<p>Allow advertising cookies to measure Pocket Retro campaigns?</p>
    <div class="pr-meta-actions"><button type="button" data-choice="accept">Accept</button>
    <button type="button" data-choice="reject">Reject</button><button type="button" data-choice="manage">Manage Preferences</button></div>
    <p data-status role="status"></p>`;
  document.body.append(banner);
  for (const panel of [dialog,banner]) panel.addEventListener("click",async event=>{
    const choice=event.target.closest("[data-choice]")?.dataset.choice;
    if (!choice) return;
    if (choice==="manage") { dialog.showModal(); return; }
    const status=panel.querySelector("[data-status]");
    try {
      await setConsent(choice==="accept");
      if (dialog.open) dialog.close();
      banner.hidden=true;
      status.textContent="";
    } catch { status.textContent="Your choice could not be saved on the server. Please retry."; }
  });
  for (const method of ["pushState","replaceState"]) {
    const original=history[method];
    history[method]=function(...args){ const value=original.apply(this,args); queueMicrotask(observePage); return value; };
  }
  window.addEventListener("popstate",()=>queueMicrotask(observePage));
  window.addEventListener("pr:meta-product",observeProduct);
  window.addEventListener("pr:meta-search",()=>trackMeta("Search"));
  window.addEventListener("storage",event=>{
    if (event.key!==preference) return;
    if (event.newValue==="reject") {
      active=false;
      pixelEnabled=false;
      ++generation;
      if (initialized) window.fbq("consent","revoke");
    }
  });
  const retryWithdrawal=()=>{
    if (withdrawalPending() && settings()!=="accept") setConsent(false).catch(()=>{});
  };
  window.addEventListener("online",retryWithdrawal);
  if (enabled && settings()==="accept") setConsent(true).catch(()=>{});
  else retryWithdrawal();
}

install();
