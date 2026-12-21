import { faqGroups } from './pixel/faq-knowledge.js?v=device-specs-1';

/* Pocket Retro FAQ | dedicated, accessible, searchable accordion page.
 * Everything is rendered client-side; no extra API requests or customer data storage.
 */
(() => {
  'use strict';
  const groups = faqGroups(document.documentElement.dataset.pixelStore === 'legacy');

  const el = (tag, cls, content) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (content !== undefined) node.textContent = content;
    return node;
  };
  function install() {
    if (document.getElementById('faq-page')) return;
    const main = document.querySelector('main');
    const footer = main?.querySelector('footer');
    if (!main || !footer) return;

    const page = el('section', 'pr-faq-page');
    page.id = 'faq-page';
    page.setAttribute('aria-labelledby', 'pr-faq-title');
    page.innerHTML = `
      <div class="pr-faq-hero">
        <div class="pr-faq-eyebrow">POCKET RETRO SUPPORT CENTRE</div>
        <h1 id="pr-faq-title">Answers, made simple<span>.</span></h1>
        <p>Everything you need to know about our consoles, shipping, accessories and support.</p>
        <label class="pr-faq-search-label" for="pr-faq-search">Search frequently asked questions</label>
        <div class="pr-faq-search-wrap">
          <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>
          <input id="pr-faq-search" type="search" placeholder="Search questions, shipping, warranty, SD cards…" autocomplete="off" />
        </div>
      </div>
      <div class="pr-faq-body">
        <div class="pr-faq-toolbar">
          <div class="pr-faq-categories" id="pr-faq-categories" aria-label="Filter FAQ categories"></div>
          <div class="pr-faq-actions"><span id="pr-faq-count" aria-live="polite"></span><button type="button" id="pr-faq-expand">Expand all</button><button type="button" id="pr-faq-collapse">Collapse all</button></div>
        </div>
        <div id="pr-faq-questions" class="pr-faq-questions"></div>
        <div id="pr-faq-empty" class="pr-faq-empty" hidden><h2>No matching questions</h2><p>Try a different search, or get in touch and we'll help you out.</p><button type="button" id="pr-faq-clear">Clear search</button></div>
        <div class="pr-faq-help"><div><span>NEED A HAND?</span><h2>We're here for you.</h2><p>Can't find the answer you need? Reach out and we'll help with your order or device.</p></div><a href="/contact">Contact Us <span aria-hidden="true">→</span></a></div>
      </div>`;
    footer.before(page);
    const chips = page.querySelector('#pr-faq-categories');
    const questions = page.querySelector('#pr-faq-questions');
    const input = page.querySelector('#pr-faq-search');
    const count = page.querySelector('#pr-faq-count');
    const empty = page.querySelector('#pr-faq-empty');
    let chosen = 'all';

    function createChip(id, title) {
      const button = el('button', 'pr-faq-chip', title);
      button.type = 'button';
      button.dataset.category = id;
      button.setAttribute('aria-pressed', String(id === chosen));
      button.addEventListener('click', () => {
        chosen = id;
        for (const b of chips.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.category === chosen));
        filter();
      });
      chips.append(button);
    }
    createChip('all', 'All topics');
    for (const group of groups) createChip(group.id, group.title);

    const nodes = [];
    for (const group of groups) {
      const section = el('section', 'pr-faq-group');
      section.dataset.category = group.id;
      const title = el('h2', '', group.title);
      const note = el('p', 'pr-faq-group-note', group.note);
      const heading = el('div', 'pr-faq-group-heading');
      heading.append(title, note);
      section.append(heading);
      for (const { question, answer, href, linkText } of group.entries) {
        const details = el('details', 'pr-faq-item');
        const summary = el('summary', '', question);
        const content = el('div', 'pr-faq-answer');
        content.append(el('p', '', answer));
        if (href && linkText) {
          const a = el('a', '', linkText);
          a.href = href;
          content.append(a);
        }
        details.append(summary, content);
        details.dataset.search = (group.title + ' ' + question + ' ' + answer).toLowerCase();
        section.append(details);
        nodes.push({details, section, group: group.id});
      }
      questions.append(section);
    }
    function filter() {
      const term = input.value.trim().toLowerCase();
      let visible = 0;
      for (const {details, group} of nodes) {
        const show = (chosen === 'all' || chosen === group) && (!term || details.dataset.search.includes(term));
        details.hidden = !show;
        if (show) visible++;
      }
      for (const section of questions.querySelectorAll('.pr-faq-group')) {
        section.hidden = !Array.from(section.querySelectorAll('details')).some(d => !d.hidden);
      }
      empty.hidden = visible !== 0;
      count.textContent = `${visible} ${visible === 1 ? 'question' : 'questions'}`;
    }
    input.addEventListener('input', filter);
    page.querySelector('#pr-faq-expand').addEventListener('click', () => {
      for (const {details} of nodes) if (!details.hidden) details.open = true;
    });
    page.querySelector('#pr-faq-collapse').addEventListener('click', () => {
      for (const {details} of nodes) details.open = false;
    });
    page.querySelector('#pr-faq-clear').addEventListener('click', () => {
      chosen = 'all'; input.value = '';
      for (const b of chips.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.category === 'all'));
      filter(); input.focus();
    });
    filter();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, {once:true});
  else install();
})();