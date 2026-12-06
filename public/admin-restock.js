const section = document.querySelector('#admin-restock');
const form = section.querySelector('form');
const table = section.querySelector('tbody');
const status = section.querySelector('[role=status]');
const preview = section.querySelector('[data-preview]');
const exportLink = section.querySelector('[data-export]');
const next = section.querySelector('[data-next]');
const prev = section.querySelector('[data-prev]');
let offset = 0;

function query() {
  return new URLSearchParams({ ...Object.fromEntries(new FormData(form)), offset: String(offset) });
}

function cell(row, content) {
  const td = document.createElement('td');
  td.textContent = content ?? '—';
  row.append(td);
}

function day(value) {
  return value ? new Date(value * 1000).toLocaleString() : '—';
}

async function refresh() {
  try {
    const params = query();
    const response = await fetch('/api/admin/restock?' + params);
    if (!response.ok) throw new Error('Unable to load restock notifications.');
    const data = await response.json();
    status.textContent = `${data.subscriptions} active subscriptions · ${data.units} requested units · ${data.queued} queued · ${data.sent} sent · ${data.failed} failed or uncertain`;
    const list = section.querySelector('[data-demand]');
    list.replaceChildren(...data.byVariant.map(variant => {
      const li = document.createElement('li');
      li.textContent = `${variant.sku} · ${variant.units} requested`;
      return li;
    }));
    for (const [name, values] of [
      ['edition',data.products.map(item=>item.edition)],['colour',data.products.map(item=>item.colour)],
      ['sku',data.products.map(item=>item.sku)],
    ]) {
      const field = name==='sku' ? section.querySelector('[data-dispatch-sku]') : form.elements.namedItem(name);
      if (field.options.length === 1) for (const value of new Set(values)) field.add(new Option(value,value));
    }
    table.replaceChildren(...data.rows.map(item => {
      const row = document.createElement('tr');
      for (const value of [item.email,item.sku,item.market,item.quantity,item.status,item.delivery_status,
        item.attempts,item.error_code,day(item.consent_at),day(item.last_notification_at),day(item.unsubscribed_at)]) cell(row,value);
      return row;
    }));
    exportLink.href = '/api/admin/restock?' + new URLSearchParams({ ...Object.fromEntries(params), format:'csv' });
    next.disabled = !data.hasMore;
    prev.disabled = !offset;
  } catch(e) { status.textContent = e.message; }
}

form.onsubmit = event => { event.preventDefault();offset=0;refresh(); };
next.onclick = () => { offset+=100;refresh(); };
prev.onclick = () => { offset=Math.max(0,offset-100);refresh(); };
const dispatchSKU = section.querySelector('[data-dispatch-sku]');
dispatchSKU.onchange = () => { preview.href = '/api/admin/restock/dispatch?' + new URLSearchParams({ sku: dispatchSKU.value }); };
section.querySelector('[data-dispatch]').onclick = async () => {
  const sku = dispatchSKU.value;
  if (!sku) { status.textContent='Choose a SKU first.';return; }
  const confirm = section.querySelector('[data-dispatch-confirm]').value;
  if (confirm !== 'SEND RESTOCK ' + sku) { status.textContent='Type SEND RESTOCK ' + sku + ' to confirm.';return; }
  try {
    const r = await fetch('/api/admin/restock/dispatch', { method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ sku,confirm }) });
    const data = await r.json();
    status.textContent = data.error || `${data.sent} sent, ${data.queued} queued for this run.`;
    section.querySelector('[data-dispatch-confirm]').value='';
  } catch { status.textContent='Dispatch unavailable.'; }
};
refresh();
