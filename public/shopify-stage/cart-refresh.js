// Returning to the page refreshes the cart. A purchase click made during that
// refresh waits for it instead of being discarded.
export function createCartRefresh(request, isBusy) {
  let pending = null;
  return {
    refresh() {
      if (pending) return pending;
      if (isBusy()) return request();
      pending = request().finally(() => { pending = null; });
      return pending;
    },
    settled: () => pending ?? Promise.resolve(),
  };
}
