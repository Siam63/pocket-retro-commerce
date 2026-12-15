import { colours, editions, money, supportsConsoleColour } from './catalogue.js?v=two-editions-1';

const container = document.getElementById('pr-compare-page');
if (container && location.pathname.replace(/\/$/, '') === '/compare-editions') {
  const columns = Object.entries(editions);
  const availability = `
    <section class="pr-availability" aria-labelledby="pr-availability-title">
      <h3 id="pr-availability-title">Colour &amp; Edition Availability</h3>
      <p>Find your favourite colour and see which console editions support it.</p>
      <div class="pr-availability-scroll" tabindex="0" role="region" aria-labelledby="pr-availability-title">
        <table aria-labelledby="pr-availability-title" aria-describedby="pr-availability-note">
          <thead><tr><th scope="col">Colour</th>${columns.map(([key, edition]) =>
            `<th scope="col" data-edition-column="${key}">${edition.name}<small>${money(edition.price)}</small></th>`).join('')}</tr></thead>
          <tbody>${Object.entries(colours).map(([colour, [name, swatch]]) =>
            `<tr><th scope="row"><span class="pr-availability-swatch" style="--swatch:${swatch}" aria-hidden="true"></span>${name}</th>${columns.map(([key]) => {
              const supported = supportsConsoleColour(key, colour);
              return `<td data-edition-column="${key}"><span class="pr-availability-sr">${supported ? 'Supported' : 'Unsupported'}</span><span aria-hidden="true" class="${supported ? 'pr-availability-yes' : 'pr-availability-no'}">${supported ? '✓' : '×'}</span></td>`;
            }).join('')}</tr>`).join('')}</tbody>
          <tfoot><tr><th scope="row">Total</th>${columns.map(([key, edition]) =>
            `<td data-edition-column="${key}">${edition.colours.length} colours</td>`).join('')}</tr></tfoot>
        </table>
      </div>
      <p id="pr-availability-note">Colour availability varies by edition. This table shows supported colour options, not current stock levels. Please refer to individual product listings for live availability.</p>
    </section>`;
  const dualLink = '/?edition=dual#pr-catalogue-editions';
  const upgradeCost = money(editions.dual.price - editions.standard.price).replace(/\.00 CAD$/, '');
  const comparisonRows = [
    ['Price', edition => money(edition.price)],
    ['RAM-chip configuration', edition => edition.specs.ram],
    ['Chipset', (edition, key) => key === 'dual'
      ? '<strong class="pr-model-accent">Upgraded RK3326</strong>'
      : edition.specs.chipset],
    ['Gaming Systems', (_edition, key) => key === 'dual'
      ? '<span class="pr-model-accent" aria-hidden="true">✓</span> Plays PSP, PlayStation &amp; N64 games alongside other supported retro systems.'
      : '<span class="pr-availability-no" aria-hidden="true">—</span> Limited PSP, PlayStation &amp; N64 compatibility. Many games may struggle or fail to run.'],
    ['Gaming Performance', (_edition, key) => key === 'dual'
      ? '<span class="pr-model-accent">Better suited for demanding 2D and 3D games, with improved performance on supported titles.</span>'
      : 'Best for classic 2D games. Some demanding 2D and 3D titles may experience slowdowns or compatibility issues.'],
    ['Operating system / firmware', edition => edition.specs.firmware],
    ['Retro gaming support', edition => edition.specs.retro],
    ['PSP emulation', edition => edition.specs.psp],
    ['Customization capabilities', edition => edition.specs.customization],
    ['Available colours', edition => edition.colours.length + ' colours'],
    ['Recommended for', edition => edition.specs.audience],
  ];
  container.innerHTML = `
    <div class="pr-compare-heading"><p>Compare Editions</p><h1 id="pr-compare-title">Find Your Perfect Console.</h1></div>
    <section class="pr-availability pr-models" aria-labelledby="pr-models-title">
      <h3 id="pr-models-title">Differences in Models</h3>
      <h4>Two editions. One timeless gaming experience.</h4>
      <p>Whether you're rediscovering your childhood favourites or looking for a more advanced retro gaming experience, there's a Pocket Retro edition for you.</p>
      <div class="pr-model-cards">${columns.map(([key, edition]) => `
        <article class="pr-model-card" data-model="${key}">
          <span class="pr-model-badge">${edition.modelBadge}</span>
          <h4>${edition.name}</h4>
          <strong>${edition.subtitle}</strong>
          <p>${edition.description}</p>
          <ul><li>${edition.specs.ram}</li><li>${edition.specs.customization}</li><li>${edition.colours.length} colours</li></ul>
          <strong>${money(edition.price)}</strong>
          <a class="primary" href="/?edition=${key}#pr-catalogue-editions" aria-label="Explore ${edition.name}">Explore Edition</a>
        </article>`).join('')}</div>
      <div class="pr-availability-scroll" tabindex="0" role="region" aria-label="Technical model comparison">
        <table class="pr-model-specs" aria-label="Technical model comparison" aria-describedby="pr-models-note">
          <thead><tr><th scope="col">Specification</th>${columns.map(([key, edition]) =>
            `<th scope="col" data-edition-column="${key}">${key === 'dual' ? '<span class="pr-model-bestseller">BEST SELLER</span>' : ''}${edition.name}</th>`).join('')}</tr></thead>
          <tbody>${comparisonRows.map(([title, value]) => `<tr><th scope="row">${title}</th>${columns.map(([key, edition]) =>
            `<td data-edition-column="${key}">${value(edition, key)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
      <p id="pr-models-note">Emulation performance varies by game, emulator settings and hardware configuration.</p>
      <div class="pr-model-upgrade">
        <h4>MORE POWER. MORE POSSIBILITIES. JUST ${upgradeCost} MORE.</h4>
        <p>Upgrade to our best-selling Dual RAM Edition for enhanced gaming performance, broader game compatibility, and a better experience with demanding retro titles.</p>
        <a class="primary" href="${dualLink}">Shop Dual RAM Edition | ${money(editions.dual.price)}</a>
      </div>
    </section>
    ${availability}`;
}
