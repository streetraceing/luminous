import { useEffect } from '../react';
import { startSpotifyOptimizations } from '../../ui/spotifyOptimizations';
import { Synchronize } from '../../ui/synchronize';
import { SyncController } from '../../types/runtime/dynamic.types';

export function SynchronizeFeature() {
  const effect = useEffect();

  effect(() => {
    const stopOptimizations = startSpotifyOptimizations();
    const controllers: SyncController[] = [
      Synchronize.uiMountWatcher(),
      Synchronize.observeCinema(),
      Synchronize.mainViewState(),
      Synchronize.leftSidebarState(),
      Synchronize.playlistBackground(),
    ];

    return () => {
      stopOptimizations();
      controllers.forEach((controller) => controller.disconnect());
    };
  }, []);

  return null;
}
