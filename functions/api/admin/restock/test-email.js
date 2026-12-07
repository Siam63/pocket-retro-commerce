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
  if (typeof env.DB?.prepare !== "function") {
    return restockJSON({ error: "Test email database binding is unavailable.", status: "rate_limit_binding" }, 503);
  }
  try {
    if (!await consumeRate(env.DB, "restock-provider-test", Math.floor(Date.now() / 3_600_000) * 60, 3)) {
      return restockError("Test email limit reached for this hour.", 429);
    }
  } catch {
    return restockJSON({ error: "Test email rate limit could not be checked.", status: "rate_limit_query" }, 503);
  }

  let message;
  try {
    message = renderRestockEmail(product, { photo: consoleImage(product.edition, product.colour), price: product.price },
      "", env.RESTOCK_SENDER_MAILING_ADDRESS, true);
  } catch {
    return restockJSON({ error: "Test email could not be rendered.", status: "template_render" }, 503);
  }

  let result;
  try {
    result = await send(env, recipient, message, "pocket-retro-restock-test/" + product.sku + "/" + input.requestId);
  } catch {
    result = { code: "provider_connection" };
  }
  if (result?.id) return restockJSON({ status: "provider_accepted" });
  const code = /^provider_(?:[1-5]\d\d|response|connection)$/.test(result?.code || "") ? result.code : "provider_unavailable";
  if (code === "provider_connection") {
    return restockJSON({ status: code, error: "Could not reach the email provider. Retry the same request." }, 503);
  }
  return restockJSON({ status: code, error: "Provider acceptance could not be confirmed." }, 502);
}

export const onRequestPost = ({request, env}) => testEmail(request, env);
