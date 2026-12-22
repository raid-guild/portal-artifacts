export function trackTravelWakeLock(travelling: () => boolean) {
  const wakeLock = navigator.wakeLock;
  if (!wakeLock) return;

  let sentinel: WakeLockSentinel | undefined;
  let pending = false;
  let active = false;
  let pageShown = true;
  let activation = 0;

  function release(lock?: WakeLockSentinel) {
    if (lock && !lock.released) void lock.release().catch(() => {});
  }

  async function acquire() {
    if (pending) return;
    pending = true;
    const attempt = activation;
    try {
      const lock = await wakeLock.request('screen');
      if (active && !document.hidden) sentinel = lock;
      else release(lock);
    } catch {
      // The system can deny a lock, for example when the battery is low.
    } finally {
      pending = false;
      // A tab can return while a request from its previous visit is in flight.
      if (active && activation !== attempt && (!sentinel || sentinel.released)) void acquire();
    }
  }

  function sync() {
    const wanted = pageShown && !document.hidden && travelling();
    if (wanted === active) return;
    active = wanted;
    if (active) {
      activation++;
      void acquire();
    } else {
      release(sentinel);
      sentinel = undefined;
    }
  }

  window.addEventListener('pagehide', () => { pageShown = false; sync(); });
  window.addEventListener('pageshow', () => { pageShown = true; sync(); });
  return sync;
}
