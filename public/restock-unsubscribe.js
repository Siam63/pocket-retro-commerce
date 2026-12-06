const key = location.hash.slice(1);
history.replaceState(null, '', location.pathname);
const button = document.querySelector('#cancel');
const status = document.querySelector('#status');
if (!key) {
  button.disabled = true;
  status.textContent = 'Open the cancellation link you received for this variant.';
}
button.addEventListener('click', async () => {
  button.disabled = true;
  try {
    const response = await fetch('/api/restock/unsubscribe', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }),
    });
    if (!response.ok) throw new Error('Unable to cancel. Check the link or try again.');
    status.textContent = 'This link no longer has an active alert.';
  } catch (error) {
    status.textContent = error.message;
    button.disabled = false;
  }
});
