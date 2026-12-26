import { designs, designImage, edges, priceText, requestMessage } from './catalogue.js?v=2';
import { createMat } from './mat.js?v=1';

const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TW = 1920, TH = 1120;
const state = { design: designs[0].id, custom: null, edge: 'regular', zones: false, currency: 'CAD' };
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

function drawZones(c) {
  const w = TW * .098, h = w * 1.42, gap = TW * .034, left = (TW - 7 * w - 6 * gap) / 2;
  const rows = [TH * .30, TH * .665];
  for (const [color, width, shift] of [['#0009', 7, 2], ['#fff', 4, 0]]) {
    c.strokeStyle = color; c.lineWidth = width;
    for (const y of rows) for (let i = 0; i < 7; i++) c.strokeRect(left + i * (w + gap) + shift, y - h / 2 + shift + TH * .04, w, h);
  }
}

function compose(image) {
  const canvas = document.createElement('canvas'); canvas.width = TW; canvas.height = TH;
  const c = canvas.getContext('2d'), iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;
  const s = Math.max(TW / iw, TH / ih);
  c.fillStyle = '#fff'; c.fillRect(0, 0, TW, TH);
  c.drawImage(image, (TW - iw * s) / 2, (TH - ih * s) / 2, iw * s, ih * s);
  if (state.zones) drawZones(c);
  return canvas;
}

async function showArt() {
  const mine = ++turn;
  let image;
  try { image = state.custom ? state.custom.image : await loadImage(designImage(state.design)); }
  catch { return; }
  if (mine !== turn) return;
  const art = compose(image);
  mat?.setArt(art);
  if (!mat) $('mat-fallback').src = art.toDataURL('image/jpeg', .85);
  $('thumb').getContext('2d').drawImage(art, 0, 0, 768, 448);
}

const designName = () => state.custom ? `Your image (${state.custom.name})` : designs.find(d => d.id === state.design).name;

function sync() {
  $('s-design').textContent = designName();
  $('s-edge').textContent = edges[state.edge];
  $('s-zones').textContent = state.zones ? 'On' : 'Off';
  const count = $('form').elements.quantity, quantity = count.validity.valid ? Number(count.value) : 1;
  $('price').textContent = priceText(state.edge, state.currency);
  $('price-note').textContent = state.currency === 'CAD' ? 'shipping within Canada included' : 'US shipping Coming Soon!';
  $('s-quantity').textContent = quantity === 1 ? '1 mat' : `${quantity} mats`;
  $('s-total').textContent = priceText(state.edge, state.currency, quantity);
  document.querySelector(`[name=currency][value=${state.currency}]`).checked = true;
  for (const input of document.querySelectorAll('[name=design]')) input.checked = !state.custom && input.value === state.design;
  document.querySelector(`[name=edge][value=${state.edge}]`).checked = true;
  document.querySelector('.upload').classList.toggle('on', Boolean(state.custom));
  mat?.setEdge(state.edge === 'stitched');
}

function pick(id) {
  state.design = id; state.custom = null;
  $('file').value = ''; note('Your image stays on this device until you send it to us.');
  sync(); showArt();
}
function note(text) { $('file-note').textContent = text; }

async function useFile(file) {
  if (!file) return;
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return note('That file won’t open here. Choose a PNG, JPG or WebP image.');
  if (file.size > 60e6) return note('That file is over 60 MB. Preview a smaller copy and email us the original.');
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    state.custom = { image, name: file.name };
    note(image.width < 2400
      ? `This image is ${image.width} pixels wide and may print soft. Send us the largest version you have.`
      : 'Looks good. We’ll ask for the original file when we reply.');
    sync(); showArt();
  } catch { note('That image wouldn’t open. Try saving it again as a PNG or JPG.'); }
}

$('swatches').append(...designs.map(d => {
  const label = document.createElement('label'); label.title = d.name;
  const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'design', value: d.id });
  const img = Object.assign(new Image(120, 70), { src: designImage(d.id, true), alt: d.name });
  input.addEventListener('change', () => pick(d.id));
  label.append(input, img); return label;
}));

$('gallery').append(...designs.map(d => {
  const li = document.createElement('li'), button = document.createElement('button'); button.type = 'button';
  button.innerHTML = '<span class="print"></span><span class="name"><strong></strong><em>See it on the mat</em><span></span></span>';
  const img = new Image(768, 448); img.loading = 'lazy'; img.alt = ''; img.src = designImage(d.id, true);
  const print = button.querySelector('.print'); print.append(img);
  button.querySelector('strong').textContent = d.name;
  button.querySelector('.name span').textContent = d.line;
  button.addEventListener('pointermove', e => {
    const r = print.getBoundingClientRect();
    print.style.setProperty('--x', `${e.clientX - r.left}px`); print.style.setProperty('--y', `${e.clientY - r.top}px`);
  });
  button.addEventListener('click', () => { pick(d.id); $('studio').scrollIntoView(); });
  li.append(button); return li;
}));

for (const input of document.querySelectorAll('[name=edge]')) input.addEventListener('change', () => { state.edge = input.value; sync(); });
for (const input of document.querySelectorAll('[name=zones]')) input.addEventListener('change', () => { state.zones = input.value === 'yes'; sync(); showArt(); });
for (const input of document.querySelectorAll('[name=currency]')) input.addEventListener('change', () => {
  state.currency = input.value; sync();
  try { localStorage.setItem('playmat-currency', input.value); } catch {}
});
$('form').elements.quantity.addEventListener('input', sync);
for (const button of document.querySelectorAll('[data-edge]')) button.addEventListener('click', () => { state.edge = button.dataset.edge; sync(); $('studio').scrollIntoView(); });
$('file').addEventListener('change', e => useFile(e.target.files[0]));

const studio = $('studio'), drop = document.querySelector('.upload');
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
form.addEventListener('submit', async event => {
  event.preventDefault();
  form.classList.add('tried');
  if (!form.checkValidity()) {
    const first = form.querySelector(':invalid'); first.focus();
    if (first.validity.customError) return say(first.validationMessage, true);
    return say(first.name === 'terms' ? 'Tick the box to confirm the artwork rights and final sale.' : 'Fill in the highlighted fields to send your request.', true);
  }
  const f = Object.fromEntries(new FormData(form)), button = form.querySelector('[type=submit]');
  button.disabled = true; say('Sending your request');
  try {
    const response = await fetch('/api/contact', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'general', first_name: f.first_name, last_name: f.last_name, email: f.email, website: f.website,
        subject: `Playmat request: ${f.quantity} x ${edges[state.edge]}`,
        description: requestMessage({ design: designName(), custom: Boolean(state.custom), edge: state.edge, zones: state.zones, currency: state.currency, ...f, country: f.country === 'other' ? f.other_country : f.country, quantity: Number(f.quantity) }),
      }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) throw Error(data?.error || 'Your request didn’t send. Try again, or email shoppocketretro@gmail.com.');
    say(state.custom ? 'Request sent. Email your artwork file to shoppocketretro@gmail.com and we’ll reply to confirm your total.' : 'Request sent. We’ll reply by email to confirm your total.');
    form.reset(); syncCountry(); sync(); form.classList.remove('tried');
  } catch (error) {
    say(error instanceof TypeError ? 'No connection. Check your internet and send it again.' : error.message, true);
  } finally { button.disabled = false; }
});

sync(); showArt();
