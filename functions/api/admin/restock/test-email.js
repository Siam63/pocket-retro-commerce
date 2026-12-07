import { requireAdmin } from "../../../_lib.js";
import { consumeRate, isSameOriginJSON, readRestockJSON, restockError, restockJSON, restockProducts } from "../../../_restock.js";
import { renderRestockEmail, submitRestockEmail } from "../../../_restock-engine.js";
import { consoleImage } from "../../../../public/catalogue.js";

const requiredTestEmailBindings = [
  "RESTOCK_TEST_EMAIL_ENABLED",
  "RESTOCK_TEST_EMAIL_RECIPIENT",
  "RESTOCK_EMAIL_SEND_KEY",
  "RESTOCK_EMAIL_FROM",
  "RESTOCK_SENDER_MAILING_ADDRESS",
];
const testRecipientPattern = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

export async function testEmail(request, env, { authorize = requireAdmin, send = submitRestockEmail } = {}) {
  try { await authorize(request, env); } catch { return restockError("Unauthorized", 401); }
  if (!isSameOriginJSON(request)) return restockError("Use the Pocket Retro admin page.", 403);
  const input = await readRestockJSON(request);
  const product = restockProducts.find(item => item.sku === input?.sku);
  if (!product || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(input?.requestId || "") ||
      Object.keys(input).some(key => !["sku","requestId"].includes(key))) return restockError("Choose an approved SKU.");
  const recipient = env.RESTOCK_TEST_EMAIL_RECIPIENT?.trim();
  const missingVariables = requiredTestEmailBindings.filter(name => !env[name]?.trim());
  const invalidRecipient = Boolean(recipient && !testRecipientPattern.test(recipient));
  const disabled = !missingVariables.includes("RESTOCK_TEST_EMAIL_ENABLED") && env.RESTOCK_TEST_EMAIL_ENABLED !== "true";
  if (missingVariables.length || invalidRecipient || disabled) {
    return restockJSON({
      error: "Controlled test email is not configured.",
      missingVariables,
      invalidRecipient,
      disabled,
    }, 409);
  }
  try {
    if (!await consumeRate(env.DB, "restock-provider-test", Math.floor(Date.now() / 3_600_000) * 60, 3)) {
      return restockError("Test email limit reached for this hour.", 429);
    }
    const message = renderRestockEmail(product, { photo: consoleImage(product.edition, product.colour), price: product.price },
      "", env.RESTOCK_SENDER_MAILING_ADDRESS, true);
    const result = await send(env, recipient, message, "pocket-retro-restock-test/" + product.sku + "/" + input.requestId);
    if (result.id) return restockJSON({ status: "provider_accepted" });
    const code = /^provider_(?:[1-5]\d\d|response)$/.test(result.code || "") ? result.code : "provider_unavailable";
    return restockJSON({ status: code, error: "Provider did not accept the test message." }, 502);
  } catch {
    return restockError("Test delivery unavailable. Check the provider or retry the same request.", 503);
  }
}

export const onRequestPost = ({request, env}) => testEmail(request, env);
