import { faqGroups } from './faq-knowledge.js?v=d226ce4dc01d';
import { limits, matchText } from './retrieval.js?v=8f4679c5ca57';
import { containsPrivateDetails, readHistory, saveHistory, supportLink } from './session.js?v=5e7fbb038c5c';
import { supportEmail } from './config.js?v=1c9697295549';

const welcome = "Hey! I'm Pixel, your Pocket Retro assistant. Got a question about the R36S Original? Ask me anything about our consoles, shipping or more!";
const fallback = "I couldn't find a reliable answer to that question in our FAQs. Our Pocket Retro team would be happy to help you!";
const clarification = 'Could you ask one complete question at a time?';
const suggestions = ['hardware', 'systems', 'delivery', 'saves'];

export function mountPixel(root, launcher) {
  const existing = root.querySelector('#pixel-panel');
  if (existing) return existing.controls;
  const entries = faqGroups(document.documentElement.dataset.pixelStore === 'legacy').flatMap(group => group.entries);
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  let storage;
  try { storage = window.sessionStorage; } catch { /* Browsing storage is optional. */ }
  let history = readHistory(storage);
  let serial = 0;
  let active;
  let worker;
  let ready = false;
  let attempted = false;
  let idleTimer;
  let currentQuestion;

  const panel = document.createElement('section');
  panel.id = 'pixel-panel';
  panel.hidden = true;
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-labelledby', 'pixel-title');
  panel.innerHTML = `
    <div class="pixel-header">
      <img src="/pixel/pixel-mascot.svg" width="36" height="36" alt="">
      <div><h2 id="pixel-title">Pixel</h2><p>Pocket Retro Assistant</p></div>
      <button type="button" data-clear aria-label="Clear conversation" title="Clear conversation">↺</button>
      <button type="button" data-close aria-label="Minimize Pixel" title="Minimize Pixel">−</button>
    </div>
    <div class="pixel-chat">
      <div class="pixel-history" role="log" aria-live="polite" aria-label="Conversation"></div>
      <div class="pixel-suggestions" aria-label="Suggested questions"></div>
      <p role="status" class="pixel-status"></p>
    </div>
    <form class="pixel-form">
      <input aria-label="Ask Pixel a question" placeholder="Ask Pixel a question..." maxlength="${limits.maxLength}" autocomplete="off">
      <button type="submit" aria-label="Send question" disabled><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 3 3 10l8 3 3 8 7-18ZM11 13l10-10"/></svg></button>
    </form>
    <div class="pixel-footer">Powered by Pocket Retro FAQs</div>`;
  root.append(panel);
  const form = panel.querySelector('form');
  const input = form.elements[0];
  const send = form.elements[1];
  const log = panel.querySelector('.pixel-history');
  const chat = panel.querySelector('.pixel-chat');
  const chips = panel.querySelector('.pixel-suggestions');
  const status = panel.querySelector('.pixel-status');

  function message(text, customer = false) {
    const item = document.createElement('article');
    item.className = customer ? 'pixel-message pixel-customer' : 'pixel-message';
    item.setAttribute('aria-label', customer ? 'You' : 'Pixel');
    const body = document.createElement('p');
    body.textContent = text;
    item.append(body);
    log.append(item);
    return item;
  }
  function answer(record) {
    const entry = byId.get(record.id);
    const item = message(entry?.answer ?? (record.clarify ? clarification : fallback));
    const internal = entry?.href && /^\/(?!\/)[\w/-]+(?:#[\w-]+)?$/.test(entry.href);
    if (entry && !internal) return;
    const link = document.createElement('a');
    link.href = internal ? entry.href : supportLink(supportEmail, record.question);
    link.textContent = internal ? entry.linkText : link.protocol === 'mailto:' ? 'Email Pocket Retro' : 'Contact Pocket Retro';
    link.addEventListener('click', () => { if (link.protocol !== 'mailto:') closePanel(false); });
    item.append(link);
  }
  function restore() {
    message(welcome);
    for (const record of history) {
      message(record.question, true);
      answer(record);
    }
    chips.hidden = history.length > 0;
    scrollLatest();
  }
  function scrollLatest() { if (!panel.hidden) chat.scrollTop = chat.scrollHeight; }
  function syncForm() { send.disabled = Boolean(active) || !input.value.trim(); }
  function complete(id, clarify = false) {
    if (!active) return;
    clearTimeout(active.timer);
    const record = { question: currentQuestion, id: byId.has(id) ? id : null, clarify };
    history = [...history.slice(-29), record];
    saveHistory(storage, history);
    answer(record);
    active = undefined;
    currentQuestion = undefined;
    status.textContent = '';
    syncForm();
    scrollLatest();
  }
  function stopWorker() {
    clearTimeout(idleTimer);
    worker?.terminate();
    worker = undefined;
    ready = false;
    status.textContent = '';
    complete(null);
  }
  function startWorker() {
    if (attempted || !window.Worker || navigator.connection?.saveData) return;
    attempted = true;
    try {
      worker = new Worker(new URL('./worker.js?v=3b678081f9a3', import.meta.url), { type: 'module' });
      idleTimer = setTimeout(stopWorker, 45000);
      worker.onmessage = ({ data }) => {
        if (data.unavailable) stopWorker();
        else if (data.ready) {
          clearTimeout(idleTimer);
          ready = true;
          if (!active) status.textContent = '';
        } else if (active?.serial === data.serial) complete(data.id);
      };
      worker.onerror = stopWorker;
      worker.postMessage({});
      status.textContent = 'Getting search ready…';
    } catch { stopWorker(); }
  }
  function submit(question) {
    if (active || !question.trim() || question.length > limits.maxLength) return;
    input.value = '';
    syncForm();
    chips.hidden = true;
    if (containsPrivateDetails(question)) {
      message('Please leave out payment details, email addresses and order numbers. For order help, use our Contact Us page.');
      scrollLatest();
      return;
    }
    message(question, true);
    const result = matchText(question, entries);
    currentQuestion = question;
    active = { serial: ++serial };
    syncForm();
    if (result.id || result.stop || !ready) {
      complete(result.id, result.clarify);
      return;
    }
    status.textContent = 'Looking through our FAQs…';
    active.timer = setTimeout(() => complete(null), 2500);
    worker.postMessage({ ...result, serial });
    scrollLatest();
  }
  for (const id of suggestions) {
    const entry = byId.get(id);
    if (!entry?.answer) continue;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.textContent = entry.question;
    chip.addEventListener('click', () => {
      submit(entry.question);
      focusPanelControl();
    });
    chips.append(chip);
  }
  function focusPanelControl() {
    panel.querySelector('[data-close]').focus({ preventScroll: true });
  }
  function openPanel(keyboardActivation = false) {
    panel.hidden = false;
    launcher.setAttribute('aria-expanded', 'true');
    scrollLatest();
    if (keyboardActivation) focusPanelControl();
    startWorker();
  }
  function closePanel(restoreFocus = true) {
    if (panel.hidden) return;
    if (document.activeElement === input) input.blur();
    panel.hidden = true;
    launcher.setAttribute('aria-expanded', 'false');
    if (restoreFocus) launcher.focus({ preventScroll: true });
  }
  panel.querySelector('[data-close]').addEventListener('click', () => closePanel());
  panel.querySelector('[data-clear]').addEventListener('click', () => {
    if (active) clearTimeout(active.timer);
    active = undefined;
    currentQuestion = undefined;
    history = [];
    saveHistory(storage, history);
    status.textContent = '';
    input.value = '';
    syncForm();
    log.replaceChildren();
    restore();
  });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) {
      event.stopPropagation();
      closePanel();
    }
  });
  input.addEventListener('input', syncForm);
  form.addEventListener('submit', event => { event.preventDefault(); submit(input.value.trim()); });
  const viewport = window.visualViewport;
  const resize = () => {
    const height = viewport?.height > 0 ? viewport.height : innerHeight;
    root.style.setProperty('--pixel-viewport', height + 'px');
    const keyboard = document.activeElement === input && (!viewport || Math.abs(viewport.scale - 1) < 0.01)
      ? Math.max(0, innerHeight - height - (viewport?.offsetTop ?? 0)) : 0;
    root.style.setProperty('--pixel-keyboard', keyboard + 'px');
  };
  viewport?.addEventListener('resize', resize);
  viewport?.addEventListener('scroll', resize);
  input.addEventListener('focus', resize);
  input.addEventListener('blur', resize);
  restore();
  resize();
  panel.controls = { openPanel, closePanel };
  return panel.controls;
}
