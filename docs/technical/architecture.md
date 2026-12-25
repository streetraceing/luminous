# Runtime architecture

## Execution model

`src/index.ts` is the runtime entry point. Vite bundles TypeScript and eagerly includes every CSS file under `src/styles`.

Boot order:

1. destroy an already injected Luminous runtime if present;
2. expose the new `window.Luminous` API;
3. register settings and initialize them if Spicetify storage is available;
4. mark the runtime active and start the one-shot splash on a visible cold launch;
5. start `Song.init()`;
6. initialize any pending settings and mount the React feature shell through Spotify's own React/ReactDOM runtime.

## Feature shell

`App` contains:

- `SynchronizeFeature` - Spotify optimizations, DOM compatibility and page-state synchronization;
- `VisibilityHoldFeature` - freezes ambient CSS animation while Spotify is hidden and releases the hold two rendered frames after the window returns;
- `DynamicBackgroundFeature` - joins Song, Canvas, Palette, Background, settings, and UI health;
- `ThemeMenuFeature` - settings modal and diagnostics.

There is no always-running JavaScript motion loop. Visible motion is CSS-driven.

## DOM observation model

Ad blockers and Spotify both mutate the DOM frequently. Luminous therefore avoids independent document-wide observers per feature.

`DomPulse` owns the single broad **structural** observer. It watches `childList` changes only; global `class`, `style`, `src`, and other attribute churn is deliberately excluded. Mutation records are bounded and coalesced. Mutations whose target is already inside `#main-view` are ignored by this global path because `MainViewPulse` owns that subtree. Sparse changes are handled quickly; saturated ad-block churn is slowed to about one dispatch every 220 ms, and an unconditional catch-up is performed only about every 750 ms. Both pulse services disconnect their MutationObservers while the document is hidden, discard queued DOM churn, then reconnect and force one refresh when it becomes visible again.

`MainViewPulse` owns one observer for the main-view subtree. Both pulse services resolve `#main-view` first and `[data-testid="main-view"]` second, so a missing ID does not turn page churn into global work. Playlist/header/page-state consumers share that observer instead of each creating another subtree observer. Connected roots are reused without another selector query on each dispatch. A saturated global catch-up only forwards a main-view refresh when the root actually changed; the page observer handles its own saturation and visibility catch-up.

Both observers use separate instances of `MutationPulse` for scheduling, subscriptions and diagnostics. Overflow during the 750 ms cooldown schedules a final refresh even if the mutation stream ends. Hiding the document or stopping the observer cancels pending frames and timers. The Cinema bridge leaves native transition attributes on `<html>` under Spotify control.

Narrow state still uses narrow observers where they are cheaper and more precise:

- the current playlist background source: `style`/`class` only on that one element;
- the left sidebar: `class` only on `#Desktop_LeftSidebar_Id`;
- the currently selected Canvas video: media events only.

This architecture is specifically intended to prevent an ad blocker mutation storm from waking every Luminous feature on every frame.

## CSS invalidation boundaries

Adaptive palette variables and scene classes are applied to `.luminous-background-effects`, not `<html>`. Two effect containers alternate during a 700 ms opacity dissolve. Colours and filters are fixed within each scene; there are no registered colour-property or filter transitions that repaint the blurred gradients on every transition frame. The outgoing container is hidden and its palette state is cleared after the dissolve, leaving only one rendered scene between changes.

Page-specific Spotify styling uses runtime state classes such as `luminous-page-home`, `luminous-page-artist`, and `luminous-page-playlist`. Broad relational selectors on `#main-view` are avoided where a small synchronization bridge can express the same state more cheaply.

## Render/compositor boundary

The adaptive scene keeps the same mesh/halo/ribbon/blob appearance, but each animated node is split into two responsibilities:

- the outer node owns geometry and transform animation;
- `.luminous-background-surface` owns the expensive gradient and blur/filter paint.

The filter surface is static between palette changes, which lets Chromium cache the rasterized blur while compositing only the moving wrapper. The artwork/captured-video buffers use the same principle: their expensive blur remains on the media elements while Drift/Float transform animation is applied to a shared `.luminous-background-media-stage` wrapper. This preserves scene quality while reducing repeated paint work and avoids restarting the media motion animation on every buffer swap.

Artwork loading has one cancellation path covering preload waits, buffer load/decode waits, and the pending swap frame. Palette loading separately aborts superseded cross-origin images before sampling; returning to an already cached palette also cancels an obsolete request. Song events only cancel palette work when the artwork URL changes, so skipping between tracks on the same album does not abort work that the unchanged React image dependency would never restart. The artwork preload cache is LRU-bounded to four images and an eight-megapixel decoded-pixel budget, and is released on background destruction.

## Hot replacement

`window.Luminous.destroy()` unmounts React, destroys Background/Canvas/Song, clears Palette and Settings resources, destroys both pulse services, and removes owned root state. Every new observer, timer, animation frame, media listener, or stream must have a matching teardown path.

## Performance invariants

New runtime work should follow these rules:

1. never react to document-wide attribute mutations;
2. never run a continuous JavaScript animation loop for decorative motion;
3. coalesce structural DOM work and cap retained mutation records;
4. scope changing CSS variables/classes to the smallest owning subtree;
5. keep expensive filter paint separate from transform-only animation when possible;
6. disable Canvas discovery when the dynamic background is disabled or artwork-only mode is selected;
7. preserve Spotify media ownership and provide artwork fallback when video is unavailable.
8. discover media from added/removed media structures and selected-video events, not every text/card update beneath an NPV or Cinema root;
9. never mirror a playlist background onto the source element itself.

## Explicit current-track refresh

`Song.getSync()` remains a cached payload read. `Song.refresh()` synchronizes from `Spicetify.Player.data.item`, emits only when the track signature changed, and returns the current payload. The music-video Artwork setting uses this explicit refresh to handle live metadata updates that arrive without `songchange`. Both payload construction and track signatures share the same non-empty artwork URL resolver, including metadata-only image variants.
