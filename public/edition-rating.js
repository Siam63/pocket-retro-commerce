export function renderEditionRating(element, { score, count, unit }) {
  element.setAttribute('aria-label', `${score} out of 5 stars based on ${count} ${unit || 'ratings'}`);
  element.style.setProperty('--pr-rating-fill', `${Number(score) * 20}%`);
  element.querySelector('.pr-ed-rating-score').textContent = score;
  element.querySelector('.pr-ed-rating-count').textContent = `(${count}${unit ? ' ' + unit : ''})`;
}
