/* Pocket Retro FAQ | dedicated, accessible, searchable accordion page.
 * Everything is rendered client-side; no extra API requests or customer data storage.
 */
(() => {
  'use strict';
  const groups = [
    {
      id: 'consoles', title: 'Consoles & Gaming', note: 'Picking the right edition and getting started',
      entries: [
        ['What is the difference between Lite, Standard and Dual RAM?', 'Lite is the affordable option with a 3.5-inch display and supplier-advertised HDMI output. Standard adds an RK3326 chipset, supplier-advertised ArkOS firmware and PSP emulation support. Premium Dual RAM uses two RAM chips, ArkOS 2.0 and a supplier-advertised V30 motherboard.', '/consoles', 'Compare editions'],
        ['Does Dual RAM mean the console has two SD card slots?', 'No. Dual RAM refers to two RAM chips on the device motherboard. It does not mean two removable SD card slots.'],
        ['What storage and games are included?', 'Physical storage capacity and any included game licences are pending verification.'],
        ['How do I get started with an R36S?', 'Charge the device as directed and follow the setup instructions for your edition. Contact us if you need help getting started.'],
        ['Which retro gaming systems can the R36S play?', 'Lite has no PSP or N64 support. Standard supports PSP emulation, with performance varying by title. Contact us if you have a specific game or system in mind.', '/contact', 'Ask about compatibility'],
        ['Can I add or remove games?', 'Yes. You can manage compatible game files using the console microSD card and a computer with a suitable reader. Back up your card first and only add games you are entitled to use.'],
        ['Can I save my game progress?', 'Many included emulators support in-game saves or save states, depending on the game and platform. Save features vary between systems.'],
        ['Which colours come with each edition?', 'Lite and Standard come in Vanta Black, Frost White and Amethyst Purple. Dual RAM offers those three plus nine additional colours. The selector shows the choices for each edition.', '/consoles', 'View colours'],
        ['Do I need Wi-Fi to play?', 'Offline play depends on the game and emulator. Network features depend on the device configuration and accessories.'],
        ['Can I use my own microSD card?', 'You can use compatible cards, but setting up the operating system and game files requires care. Make a backup before changing cards, as incompatible or incorrectly prepared cards can prevent the console from booting.']
      ]
    },
    {
      id: 'shipping', title: 'Shipping & Orders', note: 'Costs, tracking, pickup and delivery',
      entries: [
        ['Do you ship internationally?', 'Shopify shows the available shipping destinations and methods at checkout.'],
        ['How much does shipping cost?', 'Shopify confirms available shipping methods and rates for your destination at checkout.', '/shipping-returns', 'Shipping details'],
        ['Do you offer free shipping?', 'Any available shipping offers and their eligibility are confirmed at Shopify checkout.'],
        ['When will my order ship?', 'Dispatch depends on product availability and processing. Tracking is shared once your package is dispatched.'],
        ['How long does delivery take?', 'Delivery times vary based on your destination, carrier service and customs processing where applicable. Use the tracking information to follow your shipment after dispatch.'],
        ['Will I receive a tracking number?', 'Yes. Our shipping options are tracked. Your tracking details are provided after your order is dispatched.'],
        ['Can I pick up my order locally?', 'Local pickup can be arranged in Ajax, Ontario. Contact us before ordering to coordinate availability and a pickup time.', '/contact', 'Arrange pickup'],
        ['Why does an item show SOLD OUT?', 'Popular colours and accessories can sell out between restocks. The product page reflects the availability recorded in our inventory system. Check back for updates or contact us about a specific item.'],
        ['Are international customs fees included?', 'Import duties, taxes or customs-processing fees may apply depending on your destination and its rules. These are separate from Pocket Retro shipping charges unless explicitly stated at checkout.']
      ]
    },
    {
      id: 'returns', title: 'Warranty & Returns', note: 'Coverage and how we support your purchase',
      entries: [
        ['Do your consoles have a warranty?', 'Yes. Every R36S console includes a one-year voluntary hardware guarantee for manufacturing-related defects, including faulty buttons and display defects such as dead pixels.', '/shipping-returns', 'Read the policy'],
        ['What is not covered by the hardware guarantee?', 'SD card and SD card-related issues, accidental damage, drops, liquid damage, and modified or altered devices are excluded from the voluntary guarantee. This does not limit applicable consumer rights.'],
        ['What if my item arrives damaged or defective?', 'Contact us with your order information and video evidence showing the problem. Under our published policy, items damaged or defective on arrival qualify for a full refund after review, without limiting any rights provided by law.', '/contact', 'Contact support'],
        ['Can I return an item if I change my mind?', 'Please contact us before sending anything back. Our published policy specifically addresses items that arrive damaged or defective; requests for other returns are reviewed based on the circumstances and applicable consumer law. Do not ship a return without instructions.', '/contact', 'Ask about returns'],
        ['How do I request warranty support?', 'Use the Contact Us page and provide your order details, a description of the problem and any relevant photos or video. We will review the issue and discuss next steps.', '/contact', 'Get support']
      ]
    },
    {
      id: 'accessories', title: 'Accessories & Savings', note: 'Bundles, add-ons and special offers',
      entries: [
        ['Do you offer accessory bundle deals?', 'Look for the carrying-case-and-two-screen-protector set in Accessories or add it from the console selector when available. Shopify confirms any eligible offers.', '/accessories', 'Shop accessories'],
        ['Can I use an existing Pocket Retro voucher?', 'Contact us about an existing referral or voucher. Shopify confirms eligible discount codes at checkout.', '/contact', 'Ask about a voucher'],
        ['How does the $5 referral reward work?', 'Contact us about an existing referral or a previously issued $5 CAD voucher while we move to Shopify checkout.', '/shipping-returns', 'Referral information'],
        ['Can I buy accessories without purchasing a console?', 'Cases, screen protectors, SD card readers and other accessories are listed separately. Shopify confirms availability when purchasing opens.', '/accessories', 'Browse accessories'],
        ['Are accessories compatible with every handheld?', 'Our R36S accessories are intended for the listed device and dimensions. Check each product description before ordering, especially if your handheld is a different model.']
      ]
    },
    {
      id: 'help', title: 'Setup & Troubleshooting', note: 'Answers to common technical questions',
      entries: [
        ["My console won't turn on. What should I try?", 'Start by charging the device with a compatible cable and power source, then try powering it on again. If there is still no response, contact us with your order information and a short video of the issue.', '/contact', 'Contact support'],
        ['Why is my screen black when I power on the R36S?', 'A black screen can have several causes, including low charge or a problem with the system memory card. Avoid repeatedly removing the card while the console is powered on. If basic charging and restart checks do not help, contact us before attempting a reflash.', '/contact', 'Get troubleshooting help'],
        ['What if my SD card stops working?', 'First, power the console off fully. A damaged or improperly configured card may prevent startup or hide games. Keep a backup of your original files where possible. SD card-related issues are excluded from our voluntary one-year hardware guarantee, but you can still contact us for guidance.', '/contact', 'Ask for help'],
        ['How do I add games to my R36S?', 'Use a compatible microSD reader and computer, back up the card, and place legally obtained, compatible game files in the correct system folders. Folder structure and supported formats differ by emulator and firmware.'],
        ['How do I apply a tempered-glass screen protector?', 'Clean and dry the screen, align the protector carefully before lowering it, and gently press from the centre outward to remove trapped air. Check the listed dimensions for compatibility before applying.'],
        ['What if I still need help with my order or device?', 'We are happy to help. Send a message through our Contact Us page with your order information and a clear description of your question.', '/contact', 'Contact Pocket Retro']
      ]
    }
  ];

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
      for (const [question, answer, href, linkText] of group.entries) {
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
