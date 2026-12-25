import {
  DomPulse,
  findMainViewRoot,
  MAIN_VIEW_SELECTOR,
  mutationAddsOrRemovesSelector,
  nodeListTouchesSelector,
} from './domPulse';
import { MEDIA_STRUCTURE_SELECTOR } from './mediaSelectors';
import { MutationPulse, PulseOptions } from './mutationPulse';
import {
  PLAYLIST_STRUCTURE_SELECTOR,
  MAIN_VIEW_STATE_SELECTOR,
} from './pageSelectors';
import { optimizeSpotifyLists } from './spotifyOptimizations';

const TRACK_LIST =
  '[data-testid="playlist-tracklist"],[data-testid="tracklist"]';
const TRACK_ROW =
  '[data-testid="tracklist-row"],[role="row"],[data-encore-id="listRow"]';
const STRUCTURAL = [
  MEDIA_STRUCTURE_SELECTOR,
  PLAYLIST_STRUCTURE_SELECTOR,
  MAIN_VIEW_STATE_SELECTOR,
  MAIN_VIEW_SELECTOR,
  '[data-testid="tracklist"]',
].join(',');

// Fall back to the bounded scheduler for large replacements. Avoid an
// unbounded subtree scan in a microtask when an entire route is rebuilt.
const ROW_SCAN_LIMIT = 512;

function onlyRows(nodes: NodeList): boolean {
  for (const node of nodes) {
    if (node instanceof Element && !node.matches(TRACK_ROW)) return false;
  }
  return true;
}

// Restrict the fast path to row recycling within known Spotify lists.
// Header, route, NPV and cinema replacements still reach every subscriber.
function rowFilter(onSkip: () => void) {
  let previousTarget: Node | undefined;
  let inList = false;
  let inRow = false;
  let remaining = ROW_SCAN_LIMIT;

  return (record: MutationRecord) => {
    remaining -= record.addedNodes.length + record.removedNodes.length;
    if (remaining < 0) return false;
    const target = record.target;
    if (previousTarget !== target) {
      previousTarget = target;
      inList =
        target instanceof Element &&
        !!target.closest(TRACK_LIST) &&
        !target.closest(
          'section[data-test-uri^="spotify:artist:"],.before-scroll-node',
        );
      inRow =
        inList && target instanceof Element && !!target.closest(TRACK_ROW);
    }
    if (
      !inList ||
      (!inRow &&
        !(onlyRows(record.addedNodes) && onlyRows(record.removedNodes)))
    )
      return false;
    if (
      nodeListTouchesSelector(record.addedNodes, STRUCTURAL) ||
      nodeListTouchesSelector(record.removedNodes, STRUCTURAL)
    )
      return false;

    onSkip();
    return true;
  };
}

export class MainViewPulse {
  private static root: HTMLElement | null = null;
  private static observer: MutationObserver | null = null;
  private static unsubscribeDomPulse?: () => void;
  private static ignoredRowRecords = 0;
  private static pulse = new MutationPulse(
    () => {
      document.addEventListener('visibilitychange', this.onVisibility);
      this.unsubscribeDomPulse = DomPulse.subscribe(
        () => {
          if (this.attachRoot()) this.pulse.refresh();
        },
        {
          immediate: false,
          filter: (records) =>
            mutationAddsOrRemovesSelector(records, MAIN_VIEW_SELECTOR),
        },
      );
      this.attachRoot();
    },
    () => {
      this.observer?.disconnect();
      this.observer = null;
      this.root = null;
      this.unsubscribeDomPulse?.();
      this.unsubscribeDomPulse = undefined;
      document.removeEventListener('visibilitychange', this.onVisibility);
    },
  );

  private static readonly onVisibility = () => {
    this.observer?.disconnect();
    this.pulse.reset();
    if (document.hidden) return;
    if (!this.attachRoot()) this.observe();
    this.pulse.refresh();
  };

  private static attachRoot(): boolean {
    if (this.root?.isConnected && this.root.matches(MAIN_VIEW_SELECTOR))
      return false;
    const next = findMainViewRoot();
    if (next === this.root) return false;

    this.observer?.disconnect();
    this.pulse.reset();
    this.root = next;
    this.observe();
    return true;
  }

  private static observe() {
    if (!this.root || document.hidden) return;
    this.observer ??= new MutationObserver((records) => {
      const filter =
        optimizeSpotifyLists() && records.length <= ROW_SCAN_LIMIT
          ? rowFilter(() => this.ignoredRowRecords++)
          : undefined;
      this.pulse.enqueue(records, filter);
    });
    this.observer.observe(this.root, { childList: true, subtree: true });
  }

  static subscribe(listener: () => void, options?: PulseOptions) {
    return this.pulse.subscribe(listener, options);
  }

  static getRoot(): HTMLElement | null {
    return this.root?.isConnected ? this.root : null;
  }

  static getStats() {
    return {
      ...this.pulse.getStats(),
      ignoredRowRecords: this.ignoredRowRecords,
    };
  }

  static destroy() {
    this.pulse.destroy();
    this.ignoredRowRecords = 0;
  }
}
