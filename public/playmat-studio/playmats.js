import { designs as builtIn, edges, filterDesigns, imageOf, listTags, maxArtworkBytes, mergeDesigns, priceOf, priceRanges, priceText, requestMessage } from './catalogue.js?v=8';
import { drawLayout, layoutName, layouts } from './layouts.js?v=1';
import { createMat } from './mat.js?v=2';

const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TW = 1920, TH = 1120;
let designs = builtIn;
const state = { design: designs[0].id, custom: null, mode: 'design', edge: 'regular', zones: '', currency: 'CAD' };
try { if (localStorage.getItem('playmat-currency') === 'USD') state.currency = 'USD'; } catch {}
const cache = new Map();
let mat = null, turn = 0;
try { mat = createMat($('mat'), { reduced }); } catch (error) { console.error(error); }
if (!mat) { $('mat').hidden = true; $('mat-fallback').hidden = false; $('hint').hidden = true; }

function loadImage(src) {
  if (!cache.has(src)) {
    const image = new Image(); image.src = src;
    const ready = image.decode().then(() => image);
    ready.catch(() => cache.delete(src)); cache.set(src, ready);
  }
  return cache.get(src);
}

function compose(image) {
  const canvas = document.createElement('canvas'); canvas.width = TW; canvas.height = TH;
  const c = canvas.getContext('2d'), iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;
  const s = Math.max(TW / iw, TH / ih);
  c.fillStyle = '#fff'; c.fillRect(0, 0, TW, TH);
  c.drawImage(image, (TW - iw * s) / 2, (TH - ih * s) / 2, iw * s, ih * s);
  drawLayout(c, TW, TH, state.zones);
  return canvas;
}

async function showArt() {
  const mine = ++turn;
  let image;
  try { image = state.custom ? state.custom.image : await loadImage(imageOf(currentDesign() || designs[0])); }
  catch { return; }
  if (mine !== turn) return;
  const art = compose(image);
  mat?.setArt(art);
  if (!mat) $('mat-fallback').src = art.toDataURL('image/jpeg', .85);
  $('thumb').getContext('2d').drawImage(art, 0, 0, 768, 448);
}

const currentDesign = () => state.mode === 'custom' ? undefined : designs.find(d => d.id === state.design) || designs[0];
const designName = () => state.mode === 'custom' ? (state.custom ? `Your image (${state.custom.name})` : 'Your own artwork') : currentDesign().name;
const quoted = () => priceOf(state.edge, state.currency, currentDesign()) === null;

function sync() {
  $('s-design').textContent = designName();
  $('s-edge').textContent = edges[state.edge];
  $('s-zones').textContent = layoutName(state.zones);
  $('zones').value = state.zones;
  for (const input of document.querySelectorAll('#f-zones input')) input.checked = input.value === state.zones;
  const count = $('form').elements.quantity, quantity = count.validity.valid ? Number(count.value) : 1;
  $('price').textContent = priceText(state.edge, state.currency, 1, currentDesign());
  $('price-note').textContent = quoted() ? 'confirmed before you pay' : state.currency === 'CAD' ? 'shipping within Canada included' : 'US shipping Coming Soon!';
  $('s-quantity').textContent = quantity === 1 ? '1 mat' : `${quantity} mats`;
  $('s-total').textContent = priceText(state.edge, state.currency, quantity, currentDesign());
  document.querySelector(`[name=currency][value=${state.currency}]`).checked = true;
  for (const input of document.querySelectorAll('[name=design]')) input.checked = state.mode === 'design' && input.value === state.design;
  document.querySelector(`[name=edge][value=${state.edge}]`).checked = true;
  const custom = state.mode === 'custom';
  for (const upload of document.querySelectorAll('.upload')) upload.classList.toggle('on', Boolean(state.custom));
  document.querySelector(`[name=artwork][value=${state.mode}]`).checked = true;
  $('artwork-fields').hidden = $('form').elements.link.disabled = !custom;
  $('form-file-name').textContent = state.custom ? `${state.custom.name} (choose another)` : 'Choose a PNG';
  mat?.setEdge(state.edge);
}

function pick(id) {
  state.design = id; state.custom = null; state.mode = 'design';
  $('file').value = $('form-file').value = ''; note('Stays on this device until you send your request.');
  sync(); showArt();
}
const formNote = $('form-file-note').textContent;
function note(text, inForm = formNote) { $('file-note').textContent = text; $('form-file-note').textContent = inForm; }
const warn = text => note(text, text);

async function useFile(file) {
  if (!file) return;
  if (file.type !== 'image/png') return warn('That isn’t a PNG. Save it as a PNG, or paste a link in the request form.');
  if (file.size > maxArtworkBytes) return warn('That file is over 15 MB. Paste a link to it in the request form instead.');
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    state.custom = { image, name: file.name, file }; state.mode = 'custom';
    if (image.width < 2400 || image.height < 1400) warn(`This image is ${image.width} × ${image.height} pixels and may print soft. Send the largest version you have.`);
    else note('Looks good. It’s attached to your request.', 'Looks good. It goes to us when you send this request.');
    say(''); sync(); showArt();
  } catch { warn('That image wouldn’t open. Try saving it again as a PNG.'); }
}

const showSwatches = () => $('swatches').replaceChildren(...designs.slice(0, 6).map(d => {
  const label = document.createElement('label'); label.title = d.name;
  const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'design', value: d.id });
  const img = Object.assign(new Image(120, 70), { src: imageOf(d, true), alt: d.name });
  input.addEventListener('change', () => pick(d.id));
  label.append(input, img); return label;
}));

const filters = { type: '', price: '', tag: '' };
const options = {
  type: [['', 'All'], ...Object.entries(edges).map(([id, label]) => [id, label.replace(/[ -]?edge$/, '').replace('Double-stitched', 'Double stitched')])],
  price: [['', 'Any'], ...priceRanges.map(r => [r.id, r.label])],
  tag: [['', 'All']],
};

function showOptions(key) {
  $(`f-${key}`).replaceChildren(...options[key].map(([value, label]) => {
    const wrap = document.createElement('label'), span = document.createElement('span');
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: key, value, checked: filters[key] === value });
    span.textContent = label;
    input.addEventListener('change', () => { filters[key] = value; showResults(); });
    wrap.append(input, span); return wrap;
  }));
}

function openCustom() {
  state.mode = 'custom'; sync(); $('request').scrollIntoView();
}

function card({ design, options: matched }) {
  const li = document.createElement('li'), button = document.createElement('button'); button.type = 'button';
  button.innerHTML = '<span class="print"></span><span class="name"><strong></strong><b></b><span></span><em>See it on the mat</em></span>';
  const img = new Image(768, 448); img.loading = 'lazy'; img.alt = ''; img.src = imageOf(design, true);
  const print = button.querySelector('.print'); print.append(img);
  if (state.zones) {
    const zones = Object.assign(document.createElement('canvas'), { width: 768, height: 448, className: 'zones' });
    drawLayout(zones.getContext('2d'), 768, 448, state.zones); print.append(zones);
  }
  if (filters.type && filters.type !== 'regular') print.classList.add(filters.type);
  const priced = matched.filter(edge => priceOf(edge, state.currency, design) !== null)
    .sort((a, b) => priceOf(a, state.currency, design) - priceOf(b, state.currency, design));
  const edge = priced[0] || matched[0];
  button.querySelector('strong').textContent = design.name;
  button.querySelector('b').textContent = (priced.length > 1 && priceOf(edge, state.currency, design) < priceOf(priced.at(-1), state.currency, design) ? 'From ' : '') + priceText(edge, state.currency, 1, design);
  button.querySelector('.name span').textContent = design.line;
  button.addEventListener('pointermove', e => {
    const r = print.getBoundingClientRect();
    print.style.setProperty('--x', `${e.clientX - r.left}px`); print.style.setProperty('--y', `${e.clientY - r.top}px`);
  });
  button.addEventListener('click', () => {
    if (!matched.includes(state.edge) || filters.type) state.edge = edge;
    pick(design.id); $('studio').scrollIntoView();
  });
  li.append(button); return li;
}

function customCard() {
  const li = document.createElement('li'), button = document.createElement('button'); button.type = 'button';
  button.innerHTML = '<span class="print blank"><span>Your art here</span></span><span class="name"><strong>Custom mat</strong><b></b><span>Upload a PNG and we’ll print it.</span><em>Start a custom order</em></span>';
  button.querySelector('b').textContent = (!filters.type && priceOf('regular', state.currency) < priceOf('stitched', state.currency) ? 'From ' : '') + priceText(filters.type || 'regular', state.currency);
  button.addEventListener('click', () => { if (filters.type) state.edge = filters.type; openCustom(); });
  li.append(button); return li;
}

function showResults() {
  const matches = filterDesigns(filters, state.currency, designs), active = Object.values(filters).some(Boolean);
  $('gallery').replaceChildren(...matches.map(card), customCard());
  for (const [key, list] of Object.entries(options)) for (const [value] of list) {
    if (!value || key === 'type') continue; // Type stays open so its empty state can explain itself.
    const input = document.querySelector(`#f-${key} input[value=${CSS.escape(value)}]`);
    input.disabled = filters[key] !== value && !filterDesigns({ ...filters, [key]: value }, state.currency, designs).length;
  }
  $('count').textContent = matches.length ? `${matches.length} ${matches.length === 1 ? 'design' : 'designs'}, or bring your own`
    : filters.type === 'double' && filters.price ? 'Double-stitched mats are priced by email, so they don’t fall in a price range.'
      : 'No designs match. Clear a filter, or order a custom mat.';
  $('clear').hidden = !active;
}
$('filters').addEventListener('submit', e => e.preventDefault());
$('clear').addEventListener('click', () => {
  for (const key of Object.keys(filters)) { filters[key] = ''; document.querySelector(`#f-${key} input[value='']`).checked = true; }
  showResults(); $('count').scrollIntoView({ block: 'nearest' });
});

for (const input of document.querySelectorAll('[name=edge]')) input.addEventListener('change', () => { state.edge = input.value; sync(); });
function setZones(id) { state.zones = Object.hasOwn(layouts, id) ? id : ''; sync(); showResults(); showArt(); }
$('zones').addEventListener('change', () => setZones($('zones').value));
for (const input of document.querySelectorAll('[name=currency]')) input.addEventListener('change', () => {
  state.currency = input.value; sync(); showResults();
  try { localStorage.setItem('playmat-currency', input.value); } catch {}
});
$('form').elements.quantity.addEventListener('input', sync);
for (const button of document.querySelectorAll('[data-edge]')) button.addEventListener('click', () => { state.edge = button.dataset.edge; sync(); $('studio').scrollIntoView(); });
for (const id of ['file', 'form-file']) $(id).addEventListener('change', e => { useFile(e.target.files[0]); e.target.value = ''; });
document.querySelector('[data-custom]').addEventListener('click', e => { e.preventDefault(); openCustom(); });
for (const input of document.querySelectorAll('[name=artwork]')) input.addEventListener('change', () => {
  state.mode = input.value; if (state.mode === 'design') state.custom = null;
  if (state.mode === 'design') note('Stays on this device until you send your request.');
  sync(); showArt();
});

const studio = $('studio'), drop = document.querySelector('.studio .upload');
studio.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
studio.addEventListener('dragleave', () => drop.classList.remove('over'));
studio.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); useFile(e.dataTransfer.files[0]); });

if (mat) {
  if (!matchMedia('(hover: hover)').matches) $('hint').textContent = 'Drag across a corner to lift it';
  if (reduced) $('hint').hidden = true;
  const move = e => { mat.point(e.clientX, e.clientY); if (e.target === $('mat')) setTimeout(() => $('hint').classList.add('done'), 2500); };
  studio.addEventListener('pointermove', move);
  $('mat').addEventListener('pointerdown', move);
  studio.addEventListener('pointerleave', () => mat.release());
  for (const type of ['pointerup', 'pointercancel']) studio.addEventListener(type, e => { if (e.pointerType !== 'mouse') mat.release(); });
}

const form = $('form'), status = $('status'), otherCountry = form.elements.other_country;
function syncCountry() {
  const other = form.elements.country.value === 'other';
  $('other-country').hidden = otherCountry.disabled = !other;
}
form.elements.country.addEventListener('change', syncCountry);
otherCountry.addEventListener('input', () => {
  const us = /^\s*(the\s+)?(u\.?\s*s\.?(\s*a\.?)?|united states.*|america)\s*$/i.test(otherCountry.value);
  otherCountry.setCustomValidity(us ? 'US shipping is Coming Soon!' : '');
});
function say(text, bad) { status.textContent = text; status.classList.toggle('bad', Boolean(bad)); }
let unsent = null; // A saved request whose image still has to go through.

async function call(url, options) {
  const response = await fetch(url, { method: 'POST', ...options });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw Error(data?.error || 'Something went wrong on our side. Try again, or email shoppocketretro@gmail.com.');
  return data;
}

function finish() {
  unsent = null;
  form.reset(); syncCountry(); form.classList.remove('tried');
  submitButton.textContent = 'Send request';
  say('Request sent. We’ll reply by email to confirm your total.');
  sync();
}

const submitButton = form.querySelector('[type=submit]');
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitButton.disabled) return;
  const custom = state.mode === 'custom', link = form.elements.link;
  if (!unsent) {
    form.classList.add('tried');
    if (custom && !state.custom && !link.value.trim()) {
      $('form-file').focus();
      return say('Choose a PNG or paste a link to your artwork.', true);
    }
    if (!form.checkValidity()) {
      const first = form.querySelector('input:invalid, select:invalid, textarea:invalid'); first.focus();
      if (first.validity.customError) return say(first.validationMessage, true);
      return say(first.name === 'terms' ? 'Tick the box to confirm the artwork rights and final sale.' : 'Fill in the highlighted fields to send your request.', true);
    }
  }
  submitButton.disabled = true; say('Sending your request');
  try {
    if (!unsent) {
      const f = Object.fromEntries(new FormData(form)), file = custom ? state.custom?.file : null;
      const data = await call('/api/contact', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'general', first_name: f.first_name, last_name: f.last_name, email: f.email, website: f.website,
          subject: `Playmat request: ${f.quantity} x ${edges[state.edge]}`,
          description: requestMessage({ design: designName(), custom, item: currentDesign(), upload: Boolean(file), edge: state.edge, zones: state.zones, currency: state.currency, ...f, country: f.country === 'other' ? f.other_country : f.country, quantity: Number(f.quantity) }),
        }),
      });
      if (file) unsent = { id: data.id, file };
    }
    if (unsent) {
      say('Sending your image');
      await call(`/api/playmat-artwork?request=${encodeURIComponent(unsent.id)}`, { headers: { 'Content-Type': 'image/png' }, body: unsent.file });
    }
    finish();
  } catch (error) {
    const reason = error instanceof TypeError ? 'The connection dropped.' : error.message;
    if (unsent) {
      submitButton.textContent = 'Send image again';
      say(`We have your request, but not your image. ${reason} Send it again, or email it to shoppocketretro@gmail.com.`, true);
    } else say(reason, true);
  } finally { submitButton.disabled = false; }
});

function showCatalogue() {
  const tags = listTags(designs);
  options.tag = [['', 'All'], ...tags.map(tag => [tag, tag])];
  filters.tag = tags.find(tag => tag.toLowerCase() === filters.tag.toLowerCase()) || '';
  $('f-tag').closest('fieldset').hidden = !tags.length;
  for (const key of Object.keys(options)) showOptions(key);
  if (!designs.some(d => d.id === state.design) && designs.length) state.design = designs[0].id;
  showSwatches(); showResults(); sync();
}

// Links such as /playmats?tag=Space#designs or /playmats?game=pokemon open with that choice on.
const linkedGame = new URLSearchParams(location.search).get('game') || '';
if (Object.hasOwn(layouts, linkedGame)) state.zones = linkedGame;
$('zones').append(...Object.entries(layouts).map(([id, { name }]) => new Option(name, id)));
$('f-zones').append(...[['', 'None'], ...Object.entries(layouts).map(([id, { name }]) => [id, name])].map(([value, label]) => {
  const wrap = document.createElement('label'), span = document.createElement('span');
  const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'layout', value });
  span.textContent = label; input.addEventListener('change', () => setZones(value));
  wrap.append(input, span); return wrap;
}));
document.fonts?.load('600 20px Onest').then(() => { if (state.zones) { showResults(); showArt(); } }).catch(() => {});
const linkedTag = new URLSearchParams(location.search).get('tag') || '';
filters.tag = linkedTag;
showCatalogue(); showArt();
fetch('/api/playmats').then(r => r.ok ? r.json() : null).then(data => {
  if (!data?.designs) return;
  const before = currentDesign(), merged = mergeDesigns(data);
  if (!merged.length) return;
  designs = merged;
  filters.tag ||= linkedTag;
  showCatalogue();
  if (state.mode === 'design' && imageOf(before) !== imageOf(currentDesign())) showArt();
}).catch(() => {});
