import { damagedReturn, returnPolicy } from './return-policy-data.js?v=0f7c326e48f2';

function renderReturnPolicy() {
  const article = document.getElementById('returns');
  if (!article || article.hasChildNodes()) return;
  const p = returnPolicy;
  article.innerHTML = `
    <h3>14-Day Money-Back Guarantee</h3>
    <p>Customer satisfaction is our highest priority at Pocket Retro. ${p.introduction}</p>
    <h4>Return conditions</h4>
    <p>${p.condition}</p>
    <h4>Accessories</h4>
    <p>${p.accessories}</p>
    <h4>Shipping and refunds</h4>
    <p>${p.satisfactionShipping} ${p.damagedShipping}</p>
    <p>${p.refund}</p>
    <h4>International orders</h4>
    <p>${p.international}</p>
    <h4>Damaged, defective or incorrect items</h4>
    <p>${damagedReturn}</p>
    <p>${p.rights}</p>
    <p>${p.instructions} <a href="/contact">Contact Pocket Retro</a>.</p>`;
}

renderReturnPolicy();
if (document.readyState !== 'complete') {
  document.addEventListener('DOMContentLoaded', renderReturnPolicy, { once: true });
}
