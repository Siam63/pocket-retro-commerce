import { submitRestockEmail } from "./_restock-engine.js";

export const playmatInbox = "shoppocketretro@gmail.com";
export const isPlaymatRequest = message => message.subject.startsWith("Playmat request: ");

// Best effort: the request is already saved, so a failed alert never fails the customer's form.
export async function sendPlaymatAlert(env, id, message, send = submitRestockEmail) {
  if (!env.RESTOCK_EMAIL_SEND_KEY || !env.RESTOCK_EMAIL_FROM) {
    console.error("Playmat alert skipped: email provider is not configured");
    return false;
  }
  const name = `${message.first_name} ${message.last_name}`;
  const email = {
    subject: `${message.subject} from ${name}`.replace(/[\u0000-\u001f\u007f]+/g, " "),
    reply_to: message.email,
    text: `New playmat request\n\nName: ${name}\nEmail: ${message.email}\n\n${message.description}\n\nReply to this email to answer the customer. A copy is saved in the store admin.`,
  };
  let result;
  for (let attempt = 0; attempt < 2; attempt++) {
    result = await send(env, playmatInbox, email, "pocket-retro-playmat/" + id);
    if (result.id) return true;
    if (!result.retry) break;
  }
  console.error("Playmat alert not accepted: " + result.code);
  return false;
}

function base64(bytes) {
  if (bytes.toBase64) return bytes.toBase64();
  const parts = [];
  for (let i = 0; i < bytes.length; i += 32766) parts.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 32766))));
  return parts.join("");
}

export async function sendPlaymatArtwork(env, id, message, bytes, { width, height }, send = submitRestockEmail) {
  if (!env.RESTOCK_EMAIL_SEND_KEY || !env.RESTOCK_EMAIL_FROM) {
    console.error("Playmat artwork skipped: email provider is not configured");
    return false;
  }
  const name = `${message.first_name} ${message.last_name}`;
  const inches = Math.round(Math.min(width / 24, height / 14));
  const result = await send(env, playmatInbox, {
    subject: `Artwork for ${message.subject} from ${name}`.replace(/[\u0000-\u001f\u007f]+/g, " "),
    reply_to: message.email,
    text: `Print artwork attached\n\nName: ${name}\nEmail: ${message.email}\nSize: ${width} x ${height} pixels, about ${inches} pixels per inch on a 24 x 14 in mat\n\nThe order details are in the matching request email.`,
    attachments: [{ filename: `playmat-${id.slice(0, 8)}.png`, content: base64(bytes) }],
  }, "pocket-retro-playmat-artwork/" + id);
  if (result.id) return true;
  console.error("Playmat artwork not accepted: " + result.code);
  return false;
}
