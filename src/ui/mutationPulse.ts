type Listener = () => void;
export type PulseOptions = {
  immediate?: boolean;
  filter?: (records: readonly MutationRecord[]) => boolean;
};

const MAX_PENDING_RECORDS = 64;
const MIN_INTERVAL_MS = 120;
const SATURATED_INTERVAL_MS = 220;
const FULL_SYNC_INTERVAL_MS = 750;

function emptyStats() {
  return {
    mutationBatches: 0,
    observedRecords: 0,
    frames: 0,
    dispatchedListeners: 0,
    saturatedFrames: 0,
    fullSyncFrames: 0,
  };
}

// The two observers own different subtrees but use the same dispatch budget.
// A final overflow must be reconciled even if no more mutations arrive.
export class MutationPulse {
  private subscriptions = new Set<{
    listener: Listener;
    filter: PulseOptions['filter'];
  }>();
  private records: MutationRecord[] = [];
  private saturated = false;
  private force = false;
  private frame: number | undefined;
  private timer: number | undefined;
  private catchUp: number | undefined;
  private lastDispatch = 0;
  private lastFullSync = -Infinity;
  private stats = emptyStats();

  constructor(
    private readonly start: Listener,
    private readonly stop: Listener,
  ) {}

  subscribe(listener: Listener, options: PulseOptions = {}): () => void {
    const subscription = { listener, filter: options.filter };
    this.subscriptions.add(subscription);
    if (this.subscriptions.size === 1) this.start();
    if (options.immediate !== false) this.call(listener);

    return () => {
      if (!this.subscriptions.delete(subscription) || this.subscriptions.size)
        return;
      this.stop();
      this.reset();
    };
  }

  getStats() {
    return { ...this.stats };
  }

  enqueue(
    records: MutationRecord[],
    ignore?: (record: MutationRecord) => boolean,
  ) {
    this.stats.mutationBatches++;
    this.stats.observedRecords += records.length;
    if (document.hidden || this.saturated || this.force) return;

    for (const record of records) {
      if (ignore?.(record)) continue;
      if (this.records.length === MAX_PENDING_RECORDS) {
        this.saturated = true;
        break;
      }
      this.records.push(record);
    }
    if (this.records.length) this.schedule();
  }

  refresh() {
    this.force = true;
    this.schedule();
  }

  reset() {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    window.clearTimeout(this.timer);
    window.clearTimeout(this.catchUp);
    this.frame = this.timer = this.catchUp = undefined;
    this.records = [];
    this.saturated = this.force = false;
    this.lastDispatch = 0;
    this.lastFullSync = -Infinity;
  }

  destroy() {
    this.subscriptions.clear();
    this.stop();
    this.reset();
    this.stats = emptyStats();
  }

  private schedule() {
    if (
      document.hidden ||
      !this.subscriptions.size ||
      this.frame !== undefined ||
      this.timer !== undefined
    )
      return;
    const interval = this.saturated ? SATURATED_INTERVAL_MS : MIN_INTERVAL_MS;
    const delay = this.lastDispatch + interval - performance.now();
    const queue = () => {
      this.timer = undefined;
      this.frame = requestAnimationFrame(() => this.dispatch());
    };
    if (delay > 0) this.timer = window.setTimeout(queue, delay);
    else queue();
  }

  private dispatch() {
    this.frame = undefined;
    if (document.hidden) return;
    const now = performance.now();
    this.lastDispatch = now;
    const remaining = this.lastFullSync + FULL_SYNC_INTERVAL_MS - now;
    const full = this.force || (this.saturated && remaining <= 0);
    const records = this.records;
    this.stats.frames++;
    if (this.saturated) this.stats.saturatedFrames++;
    if (full) {
      this.stats.fullSyncFrames++;
      this.lastFullSync = now;
      window.clearTimeout(this.catchUp);
      this.catchUp = undefined;
    } else if (this.saturated && this.catchUp === undefined) {
      this.catchUp = window.setTimeout(() => {
        this.catchUp = undefined;
        this.refresh();
      }, remaining);
    }

    this.records = [];
    this.saturated = this.force = false;
    this.subscriptions.forEach(({ listener, filter }) => {
      if (!full && filter && !filter(records)) return;
      this.stats.dispatchedListeners++;
      this.call(listener);
    });
  }

  private call(listener: Listener) {
    try {
      listener();
    } catch (error) {
      Luminous.Logger.error('UI', 'DOM pulse listener failed', error);
    }
  }
}
