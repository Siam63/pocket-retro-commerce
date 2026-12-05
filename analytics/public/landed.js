function amountCents(value) {
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(String(value ?? "").trim());
  if (!match) throw Error("Enter amounts with up to two decimal places.");
  return Number(match[1]) * 100 + Number((match[2] || "").padEnd(2,"0"));
}

export function landedCost({ quantity:value,currency,exchangeRate:rateValue,invoice,shipping,duties }) {
  const quantity = Number(value);
  if (!/^\d{1,6}$/.test(value) || quantity < 1 || quantity > 100000) throw Error("Enter a quantity between 1 and 100,000.");
  if (!["CAD","USD","EUR","GBP"].includes(currency)) throw Error("Choose the invoice currency.");
  const rate = /^(\d{1,3})(?:\.(\d{1,6}))?$/.exec(rateValue);
  if (!rate) throw Error("Enter CAD per currency unit, with up to six decimal places.");
  const exchangeRate = Number(rate[1]) * 1_000_000 + Number((rate[2] || "").padEnd(6,"0"));
  if (!exchangeRate || (currency === "CAD" && exchangeRate !== 1_000_000)) throw Error("Enter a positive exchange rate. Use 1 for CAD.");
  const invoiceCents = amountCents(invoice);
  const shippingCents = amountCents(shipping);
  const dutiesCents = amountCents(duties);
  const landed = Number((BigInt(invoiceCents)*BigInt(exchangeRate)+500000n)/1000000n) + shippingCents + dutiesCents;
  return {
    quantity,currency,exchangeRate,invoice:invoiceCents,shipping:shippingCents,duties:dutiesCents,landed,
    unitCost:Math.floor((landed + Math.floor(quantity/2))/quantity)
  };
}
