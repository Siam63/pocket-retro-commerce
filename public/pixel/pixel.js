const root = document.createElement('aside');
root.className = 'pixel-widget';
root.innerHTML = '<button type="button" class="pixel-launcher" aria-label="Ask Pixel" aria-controls="pixel-panel" aria-expanded="false"><img src="/pixel/pixel-mascot.svg" width="38" height="38" alt=""><span aria-hidden="true">Ask Pixel</span></button>';
document.body.append(root);

const launcher = root.querySelector('button');
let openPanel;
let closePanel;

launcher.addEventListener('click', async () => {
  if (launcher.getAttribute('aria-expanded') === 'true') {
    closePanel();
    return;
  }
  launcher.disabled = true;
  try {
    ({ openPanel, closePanel } = await import('./panel.js?v=device-specs-1').then(module => module.mountPixel(root, launcher)));
    if (!root.hidden) openPanel();
  } catch {
    const link = document.createElement('a');
    link.className = 'pixel-unavailable';
    link.href = '/contact';
    link.textContent = 'Pixel is unavailable. Contact Pocket Retro';
    root.append(link);
    link.focus();
  } finally { launcher.disabled = false; }
});

function syncRoute() {
  root.hidden = /^\/(?:checkout|admin(?:[./-]|$))/.test(location.pathname);
  if (root.hidden) closePanel?.(false);
}
for (const event of ['pr:route', 'popstate']) window.addEventListener(event, syncRoute);
syncRoute();
