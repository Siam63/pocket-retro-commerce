const primaryLinks = [
  ['/consoles', 'Consoles'],
  ['/gaming-bundles#pr-bundle-collection', 'Bundles'],
  ['/accessories', 'Accessories'],
  ['/consoles#device-specs', 'Device Specs'],
  ['/reviews', 'Reviews'],
];
const moreLinks = [
  ['/consoles#why-genuine', 'Why Genuine Matters'],
  ['/gallery', 'Gallery'],
  ['/faq', 'FAQ'],
  ['/shipping-returns', 'Shipping & Returns'],
  ['/contact', 'Contact Us'],
  ['/about', 'About Us'],
];

function makeLink([href, label]) {
  return Object.assign(document.createElement('a'), { href, textContent: label });
}

export function installNavigation(nav, { primary = primaryLinks, more: extra = moreLinks } = {}) {
  const header = nav.parentElement;
  const compact = matchMedia('(max-width: 900px)');
  nav.id = 'pr-main-nav';

  const more = document.createElement('div');
  more.className = 'pr-nav-more';
  more.innerHTML = `<button type="button" class="pr-nav-more-toggle" aria-expanded="false"
    aria-controls="pr-nav-more-links">More <span aria-hidden="true">▾</span></button>
    <div id="pr-nav-more-links" class="pr-nav-more-links" hidden></div>`;
  const moreToggle = more.querySelector('button');
  const morePanel = more.querySelector('.pr-nav-more-links');
  morePanel.append(...extra.map(makeLink));
  nav.replaceChildren(...primary.map(makeLink), more);
  if (!extra.some(([href]) => href === '/checkout')) nav.append(makeLink(['/checkout', 'Checkout']));

  const menu = document.createElement('button');
  menu.type = 'button';
  menu.className = 'pr-menu-toggle';
  menu.setAttribute('aria-controls', nav.id);
  menu.innerHTML = '<span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span>';
  nav.before(menu);

  function setMore(open) {
    morePanel.hidden = !open;
    moreToggle.setAttribute('aria-expanded', String(open));
  }

  function setMenu(open) {
    nav.classList.toggle('pr-nav-open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    if (!open) setMore(false);
  }
  setMenu(false);

  menu.addEventListener('click', () => setMenu(!nav.classList.contains('pr-nav-open')));
  moreToggle.addEventListener('click', () => setMore(morePanel.hidden));
  document.addEventListener('pointerdown', event => {
    if (!more.contains(event.target)) setMore(false);
    if (!nav.contains(event.target) && !menu.contains(event.target)) setMenu(false);
  });
  nav.addEventListener('focusout', event => {
    if (!more.contains(event.relatedTarget)) setMore(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !morePanel.hidden) {
      setMore(false);
      moreToggle.focus();
      event.preventDefault();
    } else if (event.key === 'Escape' && nav.classList.contains('pr-nav-open')) {
      setMenu(false);
      menu.focus();
      event.preventDefault();
    }
  });
  moreToggle.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown') return;
    setMore(true);
    morePanel.querySelector('a').focus();
    event.preventDefault();
  });
  compact.addEventListener('change', () => setMenu(false));
  nav.addEventListener('click', event => {
    if (event.target.closest('a')) setMenu(false);
  });

  // Maintain the authenticated Inventory destination without adding a desktop column.
  fetch('/api/admin-status').then(response => response.json()).then(status => {
    if (status.authenticated) morePanel.append(makeLink(['/admin.html', 'Inventory']));
  }).catch(() => {});
  return () => setMenu(false);
}
