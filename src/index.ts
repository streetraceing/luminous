import { destroyExistingRuntime, exposeGlobalAPI } from './api/global';
import {
  destroyLuminousRuntime,
  markLuminousRuntimeActive,
} from './app/lifecycle';
import { mountLuminousApp } from './app/runtime';
import { registerLuminousSettings } from './config/settings';

import.meta.glob('./styles/**/*.css', { eager: true });

const replacing = destroyExistingRuntime();
exposeGlobalAPI(destroyLuminousRuntime);

Luminous.Logger.printBanner();
registerLuminousSettings();
if (typeof Spicetify !== 'undefined' && Spicetify.LocalStorage) {
  Luminous.Settings.init();
}
markLuminousRuntimeActive(replacing);

void Luminous.Song.init().catch((error) => {
  Luminous.Logger.error('Song', 'Initialization failed', error);
});

mountLuminousApp();
