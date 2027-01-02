/**
 * Wait for a server action to settle before navigating away from it.
 *
 * In Next 15.5 the promise a server action returns to the caller resolves
 * before the router has applied the action's result: the server-action
 * reducer resolves the caller and then returns the new router state, and
 * the action queue only clears its pending slot when that state lands a
 * tick later. A `router.push()` in that gap counts as a navigation over a
 * pending action, so Next discards the action's render, marks the queue
 * as needing a refresh, and fetches the destination twice (the push, then
 * the refresh). Yielding one macrotask lets the action settle first, so
 * the push fetches the destination once.
 *
 * This works around a Next internal (`app-router-instance` /
 * `server-action-reducer`). If a later Next resolves the action promise
 * after applying its state, this becomes a harmless no-op.
 */
export function actionSettled(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
