// The former invite purchased a discontinued console. Preserve its history in D1.
export function privateCheckout() {
  return Response.json({ error: "This checkout invitation has been retired." }, {
    status: 410, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}

export const onRequestGet = privateCheckout;
export const onRequestPost = privateCheckout;
