/* Server-authoritative offer logic. No Box savings apply ONLY to SKUs explicitly
 * marked no_box=1 by the owner. Shipping without the box is not an offer.
 */
import { isEligibleDevice } from './_bundle_offer.js';
export function calculatePromotions(items, options={}) {
  const accessory = items.find(x=>x.id==='bundle');
  const deviceQty = items.filter(isEligibleDevice).reduce((n,x)=>n+Number(x.qty||0),0);
  const bundleQty = accessory && Number(accessory.price_cents)===1500 ?
    Math.min(deviceQty,Number(accessory.qty||0)) : 0;
  const bundleCents = bundleQty*500; // $15.00 standalone, $10 with a console.
  const noBoxCents = items.filter(x=>isEligibleDevice(x) && Number(x.no_box)===1)
    .reduce((sum,x)=>sum+Math.round(Number(x.price_cents)*Number(x.qty)*0.10),0);
  const gross = items.reduce((n,x)=>n+Number(x.price_cents)*Number(x.qty),0);
  const afterDeviceOffers = Math.max(0,gross-bundleCents-noBoxCents);
  const voucherCents = options.voucher ? Math.min(500,afterDeviceOffers) : 0;
  return {bundleQty,bundleCents,noBoxCents,voucherCents,subtotal:afterDeviceOffers-voucherCents};
}
