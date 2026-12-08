const api = "/api/private-checkout";
const status = document.querySelector("#status");
const add = document.querySelector("#add");
const checkout = document.querySelector("#checkout");
const invite = location.hash.slice(1);
if (location.hash) history.replaceState(null, "", location.pathname);

async function request(body) {
  const response = await fetch(api, {
    cache: "no-store",
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "Private checkout is unavailable.");
  return result;
}

try {
  if (invite) await request({ action: "redeem", invite });
  const { priceCents } = await request();
  document.querySelector("#retail-price").textContent = "$" + (priceCents / 100).toFixed(2) + " CAD";
  status.textContent = "Invitation accepted. The console below is available for your test.";
  document.querySelector("#selection").hidden = false;
} catch (error) {
  status.textContent = error.message;
}

add.onclick = () => {
  add.hidden = true;
  checkout.hidden = false;
  checkout.focus();
  status.textContent = "One Standard Edition · Vanta Black selected.";
};
checkout.onclick = async () => {
  checkout.disabled = true;
  try {
    const { checkoutUrl } = await request({ action: "checkout" });
    location.assign(checkoutUrl);
  } catch (error) {
    status.textContent = error.message;
  }
};
