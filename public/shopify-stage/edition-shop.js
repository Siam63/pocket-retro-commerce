import { restockInquiry } from '../contact-form.js?v=shared-console-1';
import { showProductPhoto } from '../product-photo.js?v=shared-console-1';
import { colours, editions, money } from '../catalogue.js?v=shared-console-1';

const $ = selector => document.querySelector(selector);
let current = 'standard';
let colour = editions[current].colours[0];
let catalogue = { products: [], status: 'loading', cartEnabled: false };
let addToCart;

export function installEditionShop(add) {
  addToCart = add;
  const section = document.createElement('section');
  section.id = 'pr-edition-shop';
  section.className = 'pr-edition-shop';
  section.innerHTML = `
    <div class="pr-ed-head"><span>CHOOSE YOUR R36S</span><h2>Three editions. Your favourite colour.</h2>
    <p>Choose an edition and explore its colours.</p></div>
    <div class="pr-ed-tabs" role="group" aria-label="R36S edition">
      ${Object.entries(editions).map(([id, edition]) => `
        <button type="button" data-edition="${id}" aria-pressed="false"><strong>${edition.name}</strong>
        <small>${edition.position}</small><em></em></button>`).join('')}
    </div>
    <div class="pr-ed-layout">
      <div class="pr-ed-photo"><span id="pr-ed-tag"></span><img id="pr-ed-image" decoding="async" loading="lazy" hidden>
      <div class="pr-ed-photo-empty" id="pr-ed-photo-empty" hidden>
          <span class="pr-ed-photo-swatch" aria-hidden="true"></span>
          <strong data-photo-colour></strong>
          <p>Product image pending</p><small>Exact exterior pending supplier confirmation</small>
        </div><small class="pr-ed-photo-caption" id="pr-ed-photo-caption" hidden></small></div>
      <div class="pr-ed-panel"><div id="pr-ed-kicker"></div><h3 id="pr-ed-title"></h3>
        <div id="pr-ed-rating" class="pr-ed-rating" role="img"><span class="pr-ed-rating-stars" aria-hidden="true">★★★★★</span>
        <strong class="pr-ed-rating-score"></strong><span class="pr-ed-rating-count"></span></div>
        <p id="pr-ed-specs"></p>
        <div class="pr-ed-select-label">Colour <strong id="pr-ed-colour"></strong></div>
        <div id="pr-ed-swatches" class="pr-ed-swatches" role="group" aria-label="Console colour"></div>
        <p id="pr-ed-stock" role="status"></p>
        <label class="pr-ed-bundle" hidden><input id="pr-ed-bundle" type="checkbox">
          <span><b>Add carrying case + 2 screen protectors</b><small id="pr-ed-bundle-price"></small></span>
        </label>
        <div class="pr-ed-buy"><strong id="pr-ed-price">—</strong><button class="primary" id="pr-ed-add" type="button" disabled>Add to cart</button></div>
        ${restockInquiry}<p id="pr-ed-message" role="status"></p>
      </div>
    </div>
    <h3 class="pr-ed-comparison-heading">Compare R36S editions</h3>
    <div class="pr-ed-comparison">
      ${Object.values(editions).map(edition => `<div><strong>${edition.name}</strong>
        <ul>${edition.features.map(feature => `<li>${feature}</li>`).join('')}<li>${edition.colours.length} colours</li></ul></div>`).join('')}
    </div>
      <div class="pr-ed-feature pr-dual-explainer" id="pr-ed-dual-feature" hidden>
        <div class="pr-dual-explainer__head"><span>UNDER THE SHELL</span><h3>What does Dual RAM mean?</h3><p>Dual RAM refers to two RAM chips on the circuit board. The example below shows where the chips sit on an R36S board.</p></div>
        <div class="pr-dual-explainer__grid">
          <figure><img src="/images/dual-ram-board-reference.webp" alt="R36S circuit board with two RAM chips stacked on the left side of the processor" loading="lazy"><figcaption><strong>Two RAM chips</strong><span>Visible together next to the processor on this example board.</span></figcaption></figure>
          <figure><img src="/images/dual-ram-chip-promo.webp" alt="Dual RAM Edition R36S promotional illustration showing its dual-chip board design" loading="lazy"><figcaption><strong>ArkOS 2.0 · Dual RAM Edition</strong><span>Illustrative promotional image; internal components are shown for explanation.</span></figcaption></figure>
        </div>
        <p class="pr-dual-explainer__note">The supplier advertises a V30 motherboard for this edition. The board shown above illustrates chip placement.</p>
      </div>
    <p class="pr-ed-disclaimer">Storage capacity and any included game licences are pending verification.</p>`;
  $('#shop').before(section);
  section.querySelectorAll('[data-edition]').forEach(button => {
    button.addEventListener('click', () => selectEdition(button.dataset.edition));
  });
  $('#pr-ed-add').addEventListener('click', async () => {
    const product = selected();
    if (!product || $('#pr-ed-add').disabled) return;
    $('#pr-ed-add').hidden = !catalogue.cartEnabled;
  $('#pr-ed-add').disabled = true;
    const bundle = $('#pr-ed-bundle').checked ? availableBundle() : undefined;
    const result = await addToCart(product, bundle);
    renderSelection();
    if (result && selected()?.id === product.id) $('#pr-ed-message').textContent = result;
  });
  window.addEventListener('pr:select-colour', event => {
    const value = event.detail?.colour;
    if (!Object.hasOwn(colours, value)) return;
    colour = value;
    const requested = event.detail?.edition;
    if (Object.hasOwn(editions, requested) && editions[requested].colours.includes(value)) selectEdition(requested);
    else selectEdition(editions[current].colours.includes(value) ? current : 'dual');
  });
  renderEditionShop(catalogue);
}

function availableBundle() {
  return catalogue.products.find(product => product.accessory === 'bundle' && product.available);
}

function selected() {
  return catalogue.products.find(product => product.edition === current && product.colour === colour);
}

function selectEdition(id) {
  current = id;
  if (!editions[id].colours.includes(colour)) colour = editions[id].colours[0];
  const buttons = editions[id].colours.map(key => {
    const [label, hex] = colours[key];
    const button = document.createElement('button');
    button.className = 'pr-ed-chip';
    button.type = 'button';
    button.dataset.colour = key;
    button.style.setProperty('--dot', hex);
    const dot = document.createElement('i');
    dot.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.textContent = label;
    button.append(dot, text);
    button.addEventListener('click', () => {
      colour = key;
      renderSelection();
    });
    return button;
  });
  $('#pr-ed-swatches').replaceChildren(...buttons);
  renderSelection();
}

function renderSelection() {
  const edition = editions[current];
  const product = selected();
  const [label] = colours[colour];
  document.querySelectorAll('#pr-edition-shop [data-edition]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.edition === current));
  });
  document.querySelectorAll('#pr-ed-swatches button').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.colour === colour));
  });
  $('#pr-ed-colour').textContent = label;
  $('#pr-ed-kicker').textContent = edition.position;
  $('#pr-ed-tag').textContent = edition.name;
  $('#pr-ed-title').textContent = edition.name + ' · ' + label;
  if (current !== 'lite' && ['purple', 'blue'].includes(colour)) {
    const badge = document.createElement('span');
    badge.className = 'pr-best-seller';
    badge.textContent = 'Best Seller!';
    $('#pr-ed-title').append(badge);
  }
  const inquiry = $('#pr-ed-inquiry-form');
  inquiry.elements.edition.value = current;
  inquiry.elements.colour.value = colour;
  inquiry.hidden = catalogue.cartEnabled;
  $('#pr-ed-specs').textContent = edition.features.join(' · ');
  const rating = $('#pr-ed-rating');
  const dual = current === 'dual';
  rating.hidden = current === 'lite';
  const score = dual ? '5.0' : '4.8';
  const count = dual ? 104 : 47;
  rating.setAttribute('aria-label', `${score} out of 5 stars based on ${count} ratings`);
  rating.querySelector('.pr-ed-rating-stars').classList.toggle('pr-ed-rating-stars-standard', !dual);
  rating.querySelector('.pr-ed-rating-score').textContent = score;
  rating.querySelector('.pr-ed-rating-count').textContent = `(${count})`;
  $('#pr-ed-dual-feature').hidden = !dual;
  showProductPhoto($('#pr-ed-image'), {
    edition: current, colour, image: product?.image, sizes: '(max-width: 760px) 85vw, 43vw',
    caption: $('#pr-ed-photo-caption'), empty: $('#pr-ed-photo-empty'),
  });
  const stock = $('#pr-ed-stock');
  stock.dataset.available = String(Boolean(product?.available));
  stock.textContent = product ? (product.available ? 'Available' : 'Sold out')
    : catalogue.status === 'loading' ? 'Checking availability…'
    : catalogue.status === 'offline' ? 'Unable to check live availability' : 'Currently unavailable';
  const bundle = availableBundle();
  const option = $('#pr-ed-bundle');
  option.closest('label').hidden = !(bundle && catalogue.cartEnabled);
  if (!bundle) option.checked = false;
  $('#pr-ed-bundle-price').textContent = bundle ? money(bundle.price_cents) : '';
  $('#pr-ed-price').textContent = money(product?.price_cents ?? edition.price);
  $('#pr-ed-add').hidden = !catalogue.cartEnabled;
  $('#pr-ed-add').disabled = !(product?.available && catalogue.cartEnabled);
  $('#pr-ed-message').textContent = catalogue.cartEnabled
    ? 'Shipping, discounts and final totals are confirmed at checkout.'
    : 'Purchasing is paused while we prepare Shopify checkout.';
}

export function renderEditionShop(data) {
  catalogue = data;
  for (const button of document.querySelectorAll('#pr-edition-shop [data-edition]')) {
    const id = button.dataset.edition;
    const prices = data.products.filter(product => product.edition === id).map(product => product.price_cents);
    const price = prices.length ? Math.min(...prices) : editions[id].price;
    const prefix = !prices.length ? 'Planned price ' : prices.some(value => value !== price) ? 'From ' : '';
    button.querySelector('em').textContent = prefix + money(price);
  }
  if (!$('#pr-ed-swatches').children.length) selectEdition(current);
  else renderSelection();
}
