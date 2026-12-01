/**
 * Promotion rule shared by the server-side checkout:
 * an eligible R36S colour plus one $15 accessory set gets $5 off.
 * The accessory remains a separate stock-tracked SKU in D1.
 */
const DEVICE_IDS = new Set(['lake-blue-dual','blue','green','white','purple','black','tblack','red','orange','yellow']);
const COLOUR = /\b(blue|green|white|purple|black|red|orange|yellow)\b/i;
const NON_DEVICE = /\b(case|accessories|accessory|protector|screen guard|charger)\b/i;

export function isEligibleDevice(product) {
  const id=String(product?.id||'').toLowerCase();
  const name=String(product?.name||'');
  return DEVICE_IDS.has(id) || (COLOUR.test(name) && /\bR36S\b/i.test(name) && !NON_DEVICE.test(name));
}

export function calculateBundleOffer(chosen) {
  const accessory = chosen.find(p=>p.id==='bundle');
  // The base accessory set is $15, so the promotional add-on is exactly $10.
  if (!accessory || Number(accessory.price_cents)!==1499) return {quantity:0,discount_cents:0};
  const deviceUnits = chosen.filter(isEligibleDevice).reduce((n,p)=>n+Number(p.qty||0),0);
  const quantity=Math.min(deviceUnits,Number(accessory.qty||0));
  return {quantity,discount_cents:quantity*499};
}
