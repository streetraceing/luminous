const SCROLL_IDLE_MS = 160;
const SCROLL_HOSTS = [
  '#main-view',
  '[data-testid="main-view"]',
  '.main-view-container',
  '#Desktop_LeftSidebar_Id',
  '#Desktop_PanelContainer_Id',
  '[data-npv-root]',
].join(',');

export function optimizeSpotifyLists(): boolean {
  return (
    Luminous.Settings.get<boolean>('spotifyOptimizations') &&
    Luminous.Settings.get<boolean>('spotifyListOptimization')
  );
}

// The hold only affects Luminous CSS animation. Spotify retains control
// of input handling and media playback.
export function startSpotifyOptimizations(): () => void {
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let listening = false;
  let idleTimer: number | undefined;

  function resume() {
    window.clearTimeout(idleTimer);
    idleTimer = undefined;
    root.classList.remove('luminous-scroll-hold');
  }

  function onScroll(event: Event) {
    if (
      !(event.target instanceof Element) ||
      !event.target.closest(SCROLL_HOSTS)
    )
      return;
    if (idleTimer === undefined) root.classList.add('luminous-scroll-hold');
    else window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(resume, SCROLL_IDLE_MS);
  }

  function stopListening() {
    document.removeEventListener('scroll', onScroll, true);
    document.removeEventListener('visibilitychange', resume);
    listening = false;
    resume();
  }

  function sync() {
    const enabled = Luminous.Settings.get<boolean>('spotifyOptimizations');
    root.classList.toggle(
      'luminous-instant-hover',
      enabled && Luminous.Settings.get<boolean>('spotifyInstantHover'),
    );
    const pauseOnScroll =
      enabled &&
      Luminous.Settings.get<boolean>('spotifyScrollPause') &&
      Luminous.Settings.get<boolean>('dynamicBackground') &&
      Luminous.Settings.get('backgroundMotion') !== 'still' &&
      !Luminous.Settings.get<boolean>('reduceMotion') &&
      !reducedMotion.matches;
    if (listening === pauseOnScroll) return;
    if (!pauseOnScroll) return stopListening();

    document.addEventListener('scroll', onScroll, {
      capture: true,
      passive: true,
    });
    document.addEventListener('visibilitychange', resume);
    listening = true;
  }

  const unsubscribe = [
    'spotifyOptimizations',
    'spotifyInstantHover',
    'spotifyScrollPause',
    'dynamicBackground',
    'backgroundMotion',
    'reduceMotion',
  ].map((key) => Luminous.Settings.subscribe(key, sync));
  reducedMotion.addEventListener('change', sync);
  sync();

  return () => {
    reducedMotion.removeEventListener('change', sync);
    unsubscribe.forEach((remove) => remove());
    stopListening();
    root.classList.remove('luminous-instant-hover');
  };
}
