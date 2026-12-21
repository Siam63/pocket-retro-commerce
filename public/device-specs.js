import { highlights, performance, specGroups, specs } from './device-specs-data.js?v=1';

// Lucide BatteryCharging (ISC), matching the icons in r36s-features-v1.svg.
const icon = name => name === 'battery-charging' ?
  '<svg class="pr-genuine-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m11 7-3 5h4l-3 5" /><path d="M14.856 6H16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.935" /><path d="M22 14v-4" /><path d="M5.14 18H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2.936" /></svg>' :
  `<svg class="pr-genuine-icon" aria-hidden="true" focusable="false"><use href="/icons/r36s-features-v1.svg#${name}"/></svg>`;

const section = document.querySelector('#device-specs');
if (section) section.innerHTML = `
  <div class="sectionhead">
    <p class="pr-spec-eyebrow">ENGINEERED FOR RETRO GAMING</p>
    <h2 id="device-specs-title">Device Specifications</h2>
    <p>The R36S Original is a compact vertical retro gaming handheld powered by a Rockchip RK3326 quad-core processor, 1GB of Dual RAM and a vibrant 3.5-inch IPS display. Designed to bring classic gaming experiences into a portable form factor.</p>
  </div>
  <ul class="pr-genuine-specs pr-spec-highlights">${highlights.map(([symbol, value, label]) =>
    `<li>${icon(symbol)}<h3>${value}</h3><p>${label}</p></li>`).join('')}</ul>
  <div class="pr-spec-groups">${specGroups.map(([title, keys]) => `
    <section class="pr-spec-card">
      <h3>${title}</h3>
      <dl>${keys.map(key => {
        const [label, value] = specs[key];
        return `<div><dt>${label}</dt><dd>${value}</dd></div>`;
      }).join('')}</dl>
    </section>`).join('')}</div>
  <p class="pr-spec-note">Specifications may vary slightly by hardware revision. Battery life, charging times, storage compatibility and emulation performance depend on configuration and usage.</p>
  <section aria-labelledby="pr-emulation-title">
    <h3 id="pr-emulation-title">What Can the R36S Original Handle?</h3>
    <div class="pr-spec-groups">${performance.map(([symbol, title, items]) => `
      <section class="pr-spec-card pr-spec-performance">${icon(symbol)}<h4>${title}</h4>
        <ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>
      </section>`).join('')}</div>
    <p class="pr-spec-note">Game compatibility and performance vary by title, emulator, firmware and settings. More demanding 3D games may not run at full speed.</p>
  </section>`;
