import { Logger } from '../api/logger';

export type UiHealthStatus = 'booting' | 'ready';

export type UiHealthState = {
  status: UiHealthStatus;
};

type UiHealthListener = (state: UiHealthState) => void;

let state: UiHealthState = {
  status: 'booting',
};

const listeners = new Set<UiHealthListener>();

export function getUiHealth(): UiHealthState {
  return state;
}

export function setUiHealth(next: UiHealthState) {
  if (next.status === state.status) return;

  state = next;
  listeners.forEach((listener) => notifyListener(listener));
}

export function subscribeUiHealth(listener: UiHealthListener): () => void {
  listeners.add(listener);
  notifyListener(listener);

  return () => {
    listeners.delete(listener);
  };
}

function notifyListener(listener: UiHealthListener) {
  try {
    listener(state);
  } catch (error) {
    Logger.error('Main', 'UI health listener failed', error);
  }
}
