if (!document.getElementById('pixel-widget')) installPixel();

function installPixel() {
  const root = document.createElement('aside');
  root.id = 'pixel-widget';
  root.className = 'pixel-widget';
  root.innerHTML = '<button type="button" class="pixel-launcher" aria-label="Ask Pixel" aria-controls="pixel-panel" aria-expanded="false"><img src="/pixel/pixel-mascot.svg" width="38" height="38" alt=""><span aria-hidden="true">Ask Pixel</span></button>';
  document.body.append(root);

  const launcher = root.querySelector('button');
  let openPanel;
  let closePanel;
  let loading = false;
  let activation = 0;

  launcher.addEventListener('click', async event => {
    if (loading || root.hidden) return;
    if (launcher.getAttribute('aria-expanded') === 'true') {
      closePanel();
      return;
    }
    if (openPanel) {
      openPanel(event.detail === 0);
      return;
    }
    loading = true;
    const requested = ++activation;
    launcher.setAttribute('aria-busy', 'true');
    try {
      ({ openPanel, closePanel } = await import('./panel.js?v=free-shipping-1').then(module => module.mountPixel(root, launcher)));
      if (!root.hidden && requested === activation) openPanel(event.detail === 0);
    } catch {
      if (root.querySelector('.pixel-unavailable')) return;
      const link = document.createElement('a');
      link.className = 'pixel-unavailable';
      link.href = '/contact';
      link.textContent = 'Pixel is unavailable. Contact Pocket Retro';
      root.append(link);
      if (!root.hidden && requested === activation) link.focus({ preventScroll: true });
    } finally {
      loading = false;
      launcher.removeAttribute('aria-busy');
    }
  });

  function syncRoute() {
    root.hidden = /^\/(?:checkout|admin(?:[./-]|$))/.test(location.pathname);
    if (root.hidden) {
      activation++;
      closePanel?.(false);
    }
  }
  for (const event of ['pr:route', 'popstate']) window.addEventListener(event, syncRoute);
  syncRoute();
}
