import { subscribeUiHealth } from '../../ui/health';

const MIN_VISIBLE_MS = 380;
const MAX_VISIBLE_MS = 2600;
const FADE_MS = 200;

// A single surface spans both sides of React startup. A late shell can
// never bring it back, even when the client starts in a hidden window.
export function startSplash(onRemove: () => void): (() => void) | undefined {
  if (document.hidden) return;

  const splash = document.createElement('div');
  splash.className = 'luminous-splash';
  splash.setAttribute('role', 'status');
  splash.style.setProperty('--luminous-splash-fade', `${FADE_MS}ms`);
  const brand = document.createElement('span');
  brand.textContent = 'Luminous';
  splash.append(brand);

  let startedAt = 0;
  let readyTimer: number | undefined;
  let removalTimer: number | undefined;
  let unsubscribe: (() => void) | undefined;
  let closing = false;
  const deadline = window.setTimeout(close, MAX_VISIBLE_MS);

  function stopWaiting() {
    document.removeEventListener('DOMContentLoaded', mount);
    window.clearTimeout(deadline);
    window.clearTimeout(readyTimer);
    unsubscribe?.();
    unsubscribe = undefined;
  }

  function remove() {
    stopWaiting();
    window.clearTimeout(removalTimer);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    splash.removeEventListener('transitionend', onFadeEnd);
    splash.remove();
    onRemove();
  }

  function onVisibilityChange() {
    if (document.hidden) remove();
  }

  function onFadeEnd(event: TransitionEvent) {
    if (event.target === splash && event.propertyName === 'opacity') remove();
  }

  function close() {
    if (closing) return;
    closing = true;
    stopWaiting();
    if (
      !splash.isConnected ||
      document.hidden ||
      Luminous.Settings.get('reduceMotion') ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      remove();
      return;
    }

    splash.addEventListener('transitionend', onFadeEnd);
    splash.classList.add('luminous-splash--leaving');
    // Also remove it if a custom stylesheet suppresses transitionend.
    removalTimer = window.setTimeout(remove, FADE_MS + 80);
  }

  function mount() {
    if (!document.body || document.hidden) return remove();
    startedAt = performance.now();
    document.body.append(splash);
    unsubscribe = subscribeUiHealth(({ status }) => {
      window.clearTimeout(readyTimer);
      if (status !== 'ready') return;
      const elapsed = performance.now() - startedAt;
      // Give React a paint opportunity even on a slow client.
      readyTimer = window.setTimeout(
        close,
        Math.max(50, MIN_VISIBLE_MS - elapsed),
      );
    });
  }

  document.addEventListener('visibilitychange', onVisibilityChange);
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });
  return remove;
}
