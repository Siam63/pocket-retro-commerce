const section = document.querySelector('#admin-restock');
const $ = selector => section.querySelector(selector);
const form = $('form');
const table = $('tbody');
const dispatchSKU = $('[data-dispatch-sku]');
const preview = $('[data-preview]');
const testEmail = $('[data-test-email]');
const dispatch = $('[data-dispatch]');
const actionStatus = $('[data-action-status]');
const money = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });
const number = new Intl.NumberFormat('en-CA');
const pageSize = 100;
let offset = 0, readVersion = 0, products = [], retryTest, sending = false;

function options(field, placeholder, entries) {
  const previous = field.value;
  field.replaceChildren(new Option(placeholder, ''), ...entries.map(([value, label]) => new Option(label, value)));
  if (entries.some(([value]) => value === previous)) field.value = previous;
}

function colours() {
  const entries = products.filter(product => !form.elements.edition.value || product.edition === form.elements.edition.value)
    .map(product => [product.colour, product.label.split(' · ')[1]]);
  options(form.elements.colour, 'All colours', [...new Map(entries)]);
}

function setSKU(sku) {
  dispatchSKU.value = sku;
  retryTest = null;
  preview.disabled = !dispatchSKU.value;
  dispatch.disabled = testEmail.disabled = sending || !dispatchSKU.value;
}

function cell(row, content, detail) {
  const td = row.insertCell();
  td.append(content ?? '—');
  if (detail) {
    const small = document.createElement('small');
    small.textContent = detail;
    td.append(small);
  }
  return td;
}

function badge(value) {
  if (!value) return '—';
  const span = document.createElement('span');
  span.className = 'restock-admin-status';
  span.dataset.status = value;
  span.textContent = value;
  return span;
}

function timestamp(prefix, value) {
  return value ? prefix + ' ' + new Date(value * 1000).toLocaleString() : '';
}

function renderRow(item) {
  const row = document.createElement('tr');
  cell(row, item.email, item.market);
  const sku = document.createElement('button');
  sku.type = 'button';
  sku.textContent = item.sku;
  sku.setAttribute('aria-label', 'Preview ' + item.sku + ' for this subscription');
  sku.onclick = () => { setSKU(item.sku); preview.focus(); };
  cell(row, sku);
  cell(row, String(item.quantity));
  cell(row, badge(item.status));
  cell(row, badge(item.delivery_status), [item.attempts ? item.attempts + ' attempts' : '', item.error_code].filter(Boolean).join(' · '));
  cell(row, timestamp('Consent', item.consent_at), [
    timestamp('Submitted', item.last_notification_at), timestamp('Unsubscribed', item.unsubscribed_at),
  ].filter(Boolean).join(' · '));
  return row;
}

async function refresh() {
  const version = ++readVersion;
  const params = new URLSearchParams({ ...Object.fromEntries(new FormData(form)), offset: String(offset) });
  const status = $('[data-load-status]');
  status.textContent = 'Loading restock demand…';
  try {
    const response = await fetch('/api/admin/restock?' + params);
    if (!response.ok) throw new Error('Unable to load restock notifications.');
    const data = await response.json();
    if (version !== readVersion) return;
    status.textContent = `${number.format(data.subscriptions)} active variant subscriptions.`;
    for (const node of section.querySelectorAll('[data-metric]')) {
      const key = node.dataset.metric, value = data[key];
      node.textContent = value == null ? '—' : key === 'potentialCents' ? money.format(value / 100) : number.format(value);
    }
    $('[data-demand]').replaceChildren(...data.byVariant.map(variant => {
      const li = document.createElement('li');
      li.textContent = `${variant.sku} · ${variant.units} requested`;
      return li;
    }));
    if (!products.length) {
      products = data.products;
      options(form.elements.edition, 'All editions', [...new Map(products.map(item => [item.edition, item.label.split(' · ')[0]]))]);
      colours();
      options(dispatchSKU, 'Choose a SKU', products.map(item => [item.sku, item.label]));
    }
    table.replaceChildren(...data.rows.map(renderRow));
    if (!data.rows.length) table.insertRow().insertCell().textContent = 'No subscriptions match these filters.';
    $('[data-export]').href = '/api/admin/restock?' + new URLSearchParams({ ...Object.fromEntries(params), format: 'csv' });
    $('[data-next]').disabled = !data.hasMore;
    $('[data-prev]').disabled = !offset;
    $('[data-page]').textContent = 'Page ' + (offset / pageSize + 1);
  } catch (error) {
    if (version === readVersion) status.textContent = error.message;
  }
}

async function send(path, body, button) {
  if (sending) return null;
  sending = true;
  dispatch.disabled = testEmail.disabled = true;
  button.setAttribute('aria-busy','true');
  try {
    const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return await response.json();
  } catch {
    return { error: 'Request unavailable. Try again.' };
  } finally {
    sending = false;
    dispatch.disabled = testEmail.disabled = !dispatchSKU.value;
    button.removeAttribute('aria-busy');
  }
}

form.elements.edition.onchange = colours;
form.onsubmit = event => { event.preventDefault(); offset = 0; refresh(); };
$('[data-next]').onclick = () => { offset += pageSize; refresh(); };
$('[data-prev]').onclick = () => { offset = Math.max(0, offset - pageSize); refresh(); };
dispatchSKU.onchange = () => setSKU(dispatchSKU.value);
preview.onclick = () => window.open('/api/admin/restock/dispatch?' + new URLSearchParams({ sku: dispatchSKU.value }), '_blank', 'noopener');
testEmail.onclick = async () => {
  const sku = dispatchSKU.value;
  const requestId = retryTest ||= crypto.randomUUID();
  const result = await send('/api/admin/restock/test-email', { sku, requestId }, testEmail);
  if (!result) return;
  const reasons = [];
  if (result.missingVariables?.length) reasons.push('Missing: ' + result.missingVariables.join(', ') + '.');
  if (result.invalidRecipient) reasons.push('RESTOCK_TEST_EMAIL_RECIPIENT must be a single valid email address.');
  if (result.disabled) reasons.push('RESTOCK_TEST_EMAIL_ENABLED is disabled.');
  actionStatus.textContent = result.error ? result.error + (result.status ? ' (' + result.status + ')' : '') : 'TEST email accepted by the provider. Check the configured inbox.';
  if (reasons.length) actionStatus.textContent += ' ' + reasons.join(' ');
  if (!result.error && retryTest === requestId) retryTest = null;
};
const shopifyDiagnostics = {
  missing_credentials: 'Shopify credentials are missing or incomplete.',
  shop_domain_mismatch: 'The configured restock shop and storefront shop do not match.',
  credentials_exchange_rejected: 'Shopify rejected the client credentials exchange.',
  unexpected_scopes: 'The Shopify app did not return the expected read-only scopes.',
  graphql_authentication_failed: 'Shopify Admin GraphQL did not authorize the request.',
  store_identity_mismatch: 'Shopify returned a different store identity.',
  development_store_rejected: 'Shopify identified the shop as a development store.',
  oauth_network_failure: 'The Shopify token request failed or timed out.',
  oauth_http_failure: 'The Shopify token endpoint returned an unsuccessful HTTP status.',
  oauth_json_invalid: 'The Shopify token endpoint returned invalid JSON.',
  oauth_token_invalid: 'The Shopify token response contained an invalid token or expiry.',
  graphql_network_failure: 'The Shopify GraphQL request failed or timed out.',
  graphql_http_failure: 'The Shopify GraphQL endpoint returned an unsuccessful HTTP status.',
  graphql_json_invalid: 'The Shopify GraphQL endpoint returned invalid JSON.',
  graphql_query_error: 'Shopify GraphQL rejected the query or returned an invalid response structure.',
  shop_identity_missing: 'Shopify did not return the expected shop identity fields.',
  development_indicator_invalid: 'Shopify did not return a valid development-store indicator.',
  internal_error: 'The Shopify check could not complete.',
};
$('[data-shopify-status]').onclick = async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const response = await fetch('/api/admin/restock/shopify-status', { cache: 'no-store' });
    const data = await response.json();
    const explanation = Object.hasOwn(shopifyDiagnostics, data.code) ? shopifyDiagnostics[data.code] + ' (' + data.code + ')' : 'Shopify connection check unavailable.';
    const context = data.domain === 'preview_store_differs' ? ' Preview checkout uses a separate store. This check targets production only.' : '';
    const stage = ['configuration', 'oauth', 'graphql', 'internal'].includes(data.stage) ? ' Stage: ' + data.stage + '.' : '';
    const upstream = Number.isInteger(data.httpStatus) ? ' Shopify HTTP ' + data.httpStatus + '.' : '';
    actionStatus.textContent = (response.ok ? 'Production Shopify installation and read-only scopes verified.' : explanation + stage + upstream) + context;
  } catch {
    actionStatus.textContent = 'Shopify connection check unavailable.';
  } finally {
    button.disabled = false;
  }
};
dispatch.onclick = async () => {
  const sku = dispatchSKU.value;
  const confirm = $('[data-dispatch-confirm]').value;
  if (confirm !== 'SEND RESTOCK ' + sku) {
    actionStatus.textContent = 'Type SEND RESTOCK ' + sku + ' to confirm.';
    return;
  }
  const result = await send('/api/admin/restock/dispatch', { sku, confirm }, dispatch);
  if (!result) return;
  actionStatus.textContent = result.error || `${result.sent} submitted, ${result.queued} queued for this run.`;
  $('[data-dispatch-confirm]').value = '';
  if (!result.error) refresh();
};
refresh();
