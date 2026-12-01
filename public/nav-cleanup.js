/* Pocket Retro navigation guard: remove obsolete navigation-only links.
 * Does not alter shop filters or the product bundle offer.
 */
(() => {
  'use strict';
  const nav = () => document.querySelector('body > header nav');
  function removeObsoleteLinks() {
    const menu = nav();
    if (!menu) return;
    for (const link of menu.querySelectorAll('a')) {
      const label = (link.textContent || '').trim().toLowerCase();
      const url = (link.getAttribute('href') || '').trim().toLowerCase();
      if (label === 'bundles' || label === 'accessories' || url === '/bundles' || url === '/accessories') {
        link.remove();
      }
    }
  }
  function init() {
    removeObsoleteLinks();
    const menu = nav();
    if (!menu) return;
    const observer = new MutationObserver(removeObsoleteLinks);
    observer.observe(menu, {childList: true, subtree: true});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true});
  else init();
})();
