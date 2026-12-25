import { MutationPulse, PulseOptions } from './mutationPulse';

export const MAIN_VIEW_SELECTOR = '#main-view,[data-testid="main-view"]';

export function findMainViewRoot(): HTMLElement | null {
  return (
    document.getElementById('main-view') ??
    document.querySelector<HTMLElement>('[data-testid="main-view"]')
  );
}

// One structural observer shared by features that only need to know the
// Spotify tree changed. Attribute churn is excluded (ad blockers and Spotify
// update class/style attributes very frequently). #main-view mutations are
// owned by MainViewPulse, so they are filtered out here.
export class DomPulse {
  private static observer: MutationObserver | null = null;
  private static cachedMainView: HTMLElement | null = null;
  private static ignoredMainViewRecords = 0;
  private static pulse = new MutationPulse(
    () => {
      document.addEventListener('visibilitychange', this.onVisibility);
      this.observer = new MutationObserver((records) => {
        if (
          !this.cachedMainView?.isConnected ||
          !this.cachedMainView.matches(MAIN_VIEW_SELECTOR)
        ) {
          this.cachedMainView = findMainViewRoot();
        }
        this.pulse.enqueue(records, this.ignoreMainView);
      });
      this.observe();
    },
    () => {
      this.observer?.disconnect();
      this.observer = null;
      this.cachedMainView = null;
      document.removeEventListener('visibilitychange', this.onVisibility);
    },
  );

  private static readonly ignoreMainView = (record: MutationRecord) => {
    if (!this.cachedMainView?.contains(record.target)) return false;
    this.ignoredMainViewRecords++;
    return true;
  };

  private static readonly onVisibility = () => {
    this.observer?.disconnect();
    this.pulse.reset();
    if (document.hidden) return;
    this.observe();
    this.pulse.refresh();
  };

  private static observe() {
    if (!document.hidden) {
      this.observer?.observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
    }
  }

  static subscribe(listener: () => void, options?: PulseOptions) {
    return this.pulse.subscribe(listener, options);
  }

  static getStats() {
    return {
      ...this.pulse.getStats(),
      ignoredMainViewRecords: this.ignoredMainViewRecords,
    };
  }

  static destroy() {
    this.pulse.destroy();
    this.ignoredMainViewRecords = 0;
  }
}

export function mutationTouchesSelector(
  records: readonly MutationRecord[],
  selector: string,
): boolean {
  for (const record of records) {
    const target = record.target;
    if (target instanceof Element && target.closest(selector)) return true;
    if (nodeListTouchesSelector(record.addedNodes, selector)) return true;
    if (nodeListTouchesSelector(record.removedNodes, selector)) return true;
  }

  return false;
}

export function mutationAddsOrRemovesSelector(
  records: readonly MutationRecord[],
  selector: string,
): boolean {
  for (const record of records) {
    if (nodeListTouchesSelector(record.addedNodes, selector)) return true;
    if (nodeListTouchesSelector(record.removedNodes, selector)) return true;
  }

  return false;
}

export function nodeListTouchesSelector(
  nodes: NodeList,
  selector: string,
): boolean {
  for (const node of nodes) {
    if (!(node instanceof Element)) continue;
    if (node.matches(selector) || node.querySelector(selector)) return true;
  }

  return false;
}
