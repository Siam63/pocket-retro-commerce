export const restockNotify = `
  <div class="pr-restock-signup" data-restock-signup>
    <form>
      <h4>Notify Me When Available</h4>
      <p>Get an email about <strong data-restock-variant></strong> when it becomes available.</p>
      <div class="pr-restock-fields">
        <label>Email<input name="email" type="email" autocomplete="email" maxlength="180" required></label>
        <label>Preferred quantity<input name="quantity" type="number" min="1" max="20" step="1" value="1" required></label>
      </div>
      <label>Delivery market<select name="market" required><option value="CA">Canada</option><option value="US">United States</option></select></label>
      <label class="pr-restock-consent"><input name="consent" type="checkbox" required> I agree to receive a Pocket Retro email about this variant becoming available.</label>
      <label hidden>Website<input name="website" autocomplete="off" tabindex="-1"></label>
      <p>This alert is only for this variant. It does not reserve stock or place an order. <a data-restock-contact href="/contact">Contact Pocket Retro</a> for help or to ask about your information.</p>
      <button type="submit" class="primary">Notify Me When Available</button>
    </form>
    <div class="pr-restock-confirmation" role="status" aria-live="polite"></div>
  </div>`;

const controller = new WeakMap();

export function updateRestockNotify(root, selection) {
  if (!root) return;
  let current = controller.get(root);
  if (!current) {
    current = { selection: null };
    controller.set(root, current);
    const form = root.querySelector('form');
    const status = root.querySelector('[role=status]');
    const button = form.querySelector('button');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (button.disabled || !current.selection) return;
      const selected = current.selection;
      const fields = new FormData(form);
      button.disabled = true;
      status.textContent = 'Saving your request…';
      delete status.dataset.success;
      try {
        const response = await fetch('/api/restock/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ edition: selected.edition, colour: selected.colour, source: selected.source,
            email: fields.get('email'), market: fields.get('market'), quantity: Number(fields.get('quantity')),
            consent: fields.get('consent') === 'on', website: fields.get('website') }),
        });
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error(data.error || 'Unable to save your request.');
        status.textContent = 'You’re on the list for ' + selected.label + '. If you already subscribed, your existing request still applies. We’ll only contact you about this variant.';
        status.dataset.success = 'true';
        if (typeof data.cancellationPath === 'string' && data.cancellationPath.startsWith('/restock-unsubscribe.html#')) {
          const cancel = document.createElement('a');
          cancel.href = data.cancellationPath;
          cancel.textContent = 'Save the cancellation link for a new request';
          status.append(document.createElement('br'), cancel);
        }
        form.elements.consent.checked = false;
      } catch (e) {
        status.textContent = e.message;
      } finally {
        button.disabled = false;
      }
    });
  }
  if (current.selection && (current.selection.edition !== selection.edition || current.selection.colour !== selection.colour)) {
    root.querySelector('[role=status]').replaceChildren();
    delete root.querySelector('[role=status]').dataset.success;
    root.querySelector('[name=consent]').checked = false;
  }
  current.selection = selection;
  root.hidden = selection.hidden === true;
  root.querySelector('[data-restock-variant]').textContent = selection.label;
  root.querySelector('[data-restock-contact]').href = '/contact?' + new URLSearchParams({
    inquiry: 'restock', edition: selection.edition, colour: selection.colour,
  });
}
