import { designs as builtIn, designImage, listTags, tagOrder } from './catalogue.js?v=5';

const $ = id => document.getElementById(id), form = $('form'), field = form.elements;
const api = '/api/admin/playmats', maxTags = 6;
let rows = [], editing = null, tags = [], images = null, loading = 0;

async function call(path = '', method = 'GET', body) {
  let response;
  try { response = await fetch(api + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) }); }
  catch { throw Error('Couldn’t reach the store. If you’ve been signed out, refresh this page to sign in again.'); }
  const data = await response.json().catch(() => null);
  if (response.status === 401) throw Error('You’re signed out. Refresh this page to sign in again.');
  if (!response.ok || !data) throw Error(data?.error || 'Something went wrong. Try again.');
  return data;
}

function say(text, bad) { $('status').textContent = text; $('status').classList.toggle('bad', Boolean(bad)); }

// Built-in designs that were never edited show their defaults.
function everything() {
  const saved = new Map(rows.map(r => [r.id, r])), known = new Set(builtIn.map(d => d.id));
  return [
    ...rows.filter(r => !known.has(r.id)).map(r => ({ ...r, saved: true })),
    ...builtIn.map(d => ({ status: 'live', rights: 'own', rights_note: '', price_cad: null, price_usd: null, image_version: 0, ...d, ...saved.get(d.id), builtIn: true, saved: saved.has(d.id) })),
  ];
}
const picture = d => d.image_version ? `${api}?image&id=${d.id}&v=${d.image_version}` : d.builtIn ? designImage(d.id, true) : '';

function showList() {
  const query = $('search').value.trim().toLowerCase(), show = $('show').value, all = everything();
  const found = all.filter(d => (!show || d.status === show) && (!query || [d.name, ...d.tags].some(t => t.toLowerCase().includes(query))));
  $('list').replaceChildren(...found.map(d => {
    const li = document.createElement('li'); li.classList.toggle('current', editing?.id === d.id);
    const src = picture(d), art = src ? Object.assign(new Image(), { src, alt: '', loading: 'lazy' }) : Object.assign(document.createElement('span'), { className: 'blank' });
    const about = document.createElement('div'), name = document.createElement('strong'), info = document.createElement('small'), state = document.createElement('small');
    name.textContent = d.name; info.textContent = d.tags.join(', ') || 'No tags';
    state.className = `state ${d.status}`; state.textContent = d.status === 'live' ? 'Live' : d.builtIn ? 'Hidden' : 'Draft';
    about.append(name, info, state);
    const edit = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Edit' });
    edit.setAttribute('aria-label', `Edit ${d.name}`); edit.addEventListener('click', () => open(d));
    li.append(art, about, edit); return li;
  }));
  $('list-status').textContent = found.length ? `${found.length} of ${all.length} designs` : 'No designs match. Clear the search or add a design.';
}

function showTags() {
  const known = listTags([{ tags: tagOrder }, ...everything(), { tags }]);
  $('tags').replaceChildren(...known.map(tag => {
    const on = tags.some(t => t.toLowerCase() === tag.toLowerCase());
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: tag });
    button.setAttribute('aria-pressed', on);
    button.addEventListener('click', () => { on ? tags = tags.filter(t => t.toLowerCase() !== tag.toLowerCase()) : addTag(tag); showTags(); });
    return button;
  }));
  $('known-tags').replaceChildren(...known.map(value => Object.assign(document.createElement('option'), { value })));
}
function addTag(value) {
  const tag = value.trim().replace(/\s+/g, ' ');
  if (!tag || tags.some(t => t.toLowerCase() === tag.toLowerCase())) return;
  if (tags.length >= maxTags) return say(`Use up to ${maxTags} tags. Remove one first.`, true);
  tags.push(tag); say('');
}

function syncRights() {
  const licensed = field.rights.value === 'licensed';
  $('rights-note').firstChild.textContent = licensed ? 'Licence holder and agreement or reference number' : 'Rights details (optional)';
}

const fileNote = $('file-note').textContent;
function clearArt() { $('preview').getContext('2d').clearRect(0, 0, 768, 448); images = null; $('file').value = ''; $('file-note').textContent = fileNote; $('file-note').classList.remove('bad'); }

function open(d) {
  editing = d || null; tags = [...(d?.tags || [])]; form.reset(); clearArt(); say('');
  $('form-title').textContent = d ? `Edit ${d.name}` : 'Add a design';
  $('save').textContent = d ? 'Save changes' : 'Save design';
  $('cancel').hidden = !d; $('delete').hidden = !d?.saved;
  $('delete').textContent = d?.builtIn ? 'Reset to original' : 'Delete design';
  if (d) {
    for (const key of ['name', 'line', 'rights', 'rights_note', 'status']) field[key].value = d[key];
    for (const key of ['price_cad', 'price_usd']) field[key].value = d[key] === null ? '' : d[key] / 100;
    const src = picture(d), mine = ++loading;
    if (src) { const image = new Image(); image.src = src; image.decode().then(() => { if (mine === loading && !images) $('preview').getContext('2d').drawImage(image, 0, 0, 768, 448); }).catch(() => {}); }
  } else loading++;
  syncRights(); showTags(); showList();
  if (d) { $('form-title').scrollIntoView({ block: 'nearest' }); field.name.focus({ preventScroll: true }); }
}

function render(image, width, height, quality, limit) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const c = canvas.getContext('2d'), scale = Math.max(width / image.width, height / image.height);
  c.fillStyle = '#fff'; c.fillRect(0, 0, width, height); c.imageSmoothingQuality = 'high';
  c.drawImage(image, (width - image.width * scale) / 2, (height - image.height * scale) / 2, image.width * scale, image.height * scale);
  for (let q = quality; q > .3; q -= .1) {
    const data = canvas.toDataURL('image/jpeg', q).split(',')[1];
    if (data.length <= limit) return { canvas, data };
  }
  throw Error('too large');
}

$('file').addEventListener('change', async event => {
  const file = event.target.files[0], note = $('file-note'); if (!file) return;
  loading++;
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const large = render(image, 1920, 1120, .9, 1_450_000), small = render(image, 768, 448, .86, 380_000);
    images = { large: large.data, small: small.data };
    $('preview').getContext('2d').drawImage(large.canvas, 0, 0, 768, 448);
    note.classList.remove('bad');
    note.textContent = image.width < 1920 ? `This image is ${image.width} pixels wide, so it may look soft on the page. Keep your full-size print file separately.` : 'Ready to save. Keep your full-size print file separately, since the website copy is smaller.';
  } catch { note.classList.add('bad'); note.textContent = 'That image wouldn’t open. Choose a PNG, JPG or WebP.'; }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if ($('save').disabled) return;
  addTag($('tag').value); $('tag').value = '';
  if (!field.name.value.trim()) { field.name.focus(); return say('Add a name.', true); }
  if (!images && !editing) return say('Choose the artwork first.', true);
  const body = Object.fromEntries(['name', 'line', 'rights', 'rights_note', 'status', 'price_cad', 'price_usd'].map(key => [key, field[key].value]));
  $('save').disabled = true; say('Saving');
  try {
    const { id } = await call(editing ? `?id=${editing.id}` : '', 'POST', { ...body, tags, images: images || undefined });
    ({ designs: rows } = await call());
    open(everything().find(d => d.id === id));
    say(body.status === 'live' ? 'Saved. It shows on the playmat page within a minute.' : 'Saved as a draft.');
  } catch (error) { say(error.message, true); }
  finally { $('save').disabled = false; }
});

$('delete').addEventListener('click', async () => {
  const d = editing;
  if (!confirm(d.builtIn ? `Reset ${d.name} to the original? Your edits will be lost.` : `Delete ${d.name}? This can’t be undone.`)) return;
  try {
    await call(`?id=${d.id}`, 'DELETE'); ({ designs: rows } = await call());
    open(null); say(d.builtIn ? `${d.name} is back to the original.` : `${d.name} deleted.`);
  } catch (error) { say(error.message, true); }
});

$('new').addEventListener('click', () => { open(null); $('form-title').scrollIntoView({ block: 'nearest' }); field.name.focus({ preventScroll: true }); });
$('cancel').addEventListener('click', () => open(null));
$('add-tag').addEventListener('click', () => { addTag($('tag').value); $('tag').value = ''; showTags(); });
$('tag').addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); $('add-tag').click(); } });
field.rights.addEventListener('change', syncRights);
$('search').addEventListener('input', showList); $('show').addEventListener('change', showList);

open(null);
call().then(data => { rows = data.designs; showTags(); showList(); }).catch(error => {
  $('list').replaceChildren(); $('list-status').textContent = error.message; $('list-status').classList.add('bad'); $('save').disabled = true;
});
