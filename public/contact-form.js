import { colours, editions } from "./catalogue.js";

export function createContactPage() {
  const section = document.createElement("section");
  section.id = "contact-page";
  section.innerHTML = `<h1>Contact Pocket Retro</h1>
    <p>Ask about availability or send us a question. A restock inquiry does not place an order, reserve inventory, or require payment.</p>
    <form id="contact-form">
      <label>Inquiry type<select name="kind"><option value="general">General question</option><option value="restock">Restock availability</option></select></label>
      <label>First name<input name="first_name" autocomplete="given-name" maxlength="80" required></label>
      <label>Last name<input name="last_name" autocomplete="family-name" maxlength="80" required></label>
      <label>Email<input name="email" autocomplete="email" type="email" maxlength="180" required></label>
      <fieldset id="restock-preferences" hidden disabled>
        <legend>Your preferences</legend>
        <label>Edition<select name="edition" required></select></label>
        <label>Colour<select name="colour" required></select></label>
        <label>Preferred quantity<input name="quantity" type="number" min="1" max="20" step="1" value="1" required></label>
      </fieldset>
      <label id="contact-subject">Subject<input name="subject" maxlength="120" required></label>
      <label><span id="contact-description">Message</span><textarea name="description" maxlength="3000" required></textarea></label>
      <label hidden>Website<input name="website" tabindex="-1" autocomplete="off"></label>
      <p>We use your email and preferences to respond to this inquiry. This form does not subscribe you to marketing. Please leave out payment details.</p>
      <button class="primary">Send inquiry</button><p role="status" aria-live="polite"></p>
    </form>`;

  const form = section.querySelector("form");
  const { kind,edition,colour,subject,description } = form.elements;
  const fields = section.querySelector("#restock-preferences");
  const label = section.querySelector("#contact-description");
  const status = form.querySelector("[role=status]");
  const button = form.querySelector("button");
  const option = (name,value) => new Option(name,value);

  edition.replaceChildren(option("Choose an edition",""),...Object.entries(editions).map(([key,value])=>option(value.name,key)));
  function updateColours(preferred = "") {
    const supported = editions[edition.value]?.colours || [];
    colour.replaceChildren(option("Choose a colour",""),...supported.map(key=>option(colours[key][0],key)));
    colour.value = supported.includes(preferred) ? preferred : "";
  }
  function updateKind() {
    const restock = kind.value === "restock";
    fields.hidden = fields.disabled = !restock;
    subject.disabled = restock;
    subject.parentElement.hidden = restock;
    description.required = !restock;
    label.textContent = restock ? "Additional details (optional)" : "Message";
  }
  const query = new URLSearchParams(location.search);
  if (query.get("inquiry") === "restock") {
    kind.value = "restock";
    if (Object.hasOwn(editions,query.get("edition"))) edition.value = query.get("edition");
  }
  updateColours(query.get("colour") || "");
  updateKind();
  kind.onchange = updateKind;
  edition.onchange = () => updateColours();
  form.onsubmit = async event => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = "Sending…";
    try {
      const response = await fetch("/api/contact",{
        method:"POST",headers:{ "Content-Type":"application/json" },
        body:JSON.stringify(Object.fromEntries(new FormData(form)))
      });
      const data = await response.json().catch(()=>null);
      if (!response.ok || !data?.ok) throw Error(data?.error || "Unable to send your inquiry. Please try again.");
      form.reset();
      updateColours();
      updateKind();
      status.textContent = "Inquiry received. We’ll reply by email.";
    } catch (error) {
      status.textContent = error.message;
    } finally { button.disabled = false; }
  };
  return section;
}
