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
