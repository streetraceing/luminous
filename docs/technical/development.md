# Development, validation, and performance

## Toolchain

The project is TypeScript + Vite. React is a development type dependency only; production uses Spotify's React/ReactDOM runtime.

Common development commands:

```bash
npm install
npm run prettier:write
npm run typecheck
npm run lint:check
npm run build
npm run check
npm run watch
npm run apply
npm run revert
```

`npm run check` is the non-mutating validation path: typecheck, lint check, then build. Use `npm run lint:fix` only when autofixes are intentionally wanted.

## Repository agent rules

The root `AGENTS.md` is authoritative for automated changes in this repository. In particular:

1. update relevant documentation when architecture, runtime behavior, settings, performance, workflow, or user-facing behavior changes materially;
2. preserve the root `README.md` visual style/structure and change only facts when necessary;
3. version/release automation is operator-owned. Never manually change the project version — in `package.json` or in the `?version=` strings of `manifest.json` — and never run, edit, create, or replace `vite/releaseScript.ts`, `npm run release`, npm version commands, or equivalent automation; version updates are only proposed in the reply;
4. recommend exactly one of `none`, `patch`, `minor`, or `major` for every change set, based on user-facing impact rather than the commit type alone: `none` when the shipped theme is unaffected (metadata, docs, comments, internal cleanups), `patch` for backward-compatible fixes, `minor` for new user-facing functionality or settings, and `major` only when existing setups break;
5. end the reply to every change request with a brief commit-style message on its own line (`<type>: <summary>` using types such as `feat`, `fix`, `chore`, `docs`, `refactor`, `perf`, `test`, or `build`) that the operator can reuse as a git commit subject; the message is report-only, and git commits are created only when the user explicitly asks for that.

## Linting ambient Spicetify declarations

`src/types/**/*.d.ts` describes the external Spotify/Spicetify runtime. Some upstream-compatible surfaces intentionally use `any`; ESLint disables `@typescript-eslint/no-explicit-any` only for those declaration files. Application/build TypeScript remains under the recommended rule set.

## Performance architecture

The most important CPU rule is to avoid multiplying Spotify/ad-block DOM churn.

- `DomPulse`: one global child-list observer, no global attribute observation, and no duplicate processing of records already inside `#main-view`. Retained records are bounded; saturated streams slow to roughly 4-5 dispatches per second and force a complete catch-up only about every 750 ms.
- `MainViewPulse`: one `#main-view` child-list observer shared by all page synchronizers with the same bounded/filterable saturation policy.
- local attributes: the playlist source, left-sidebar class, and the active protected-video frame-to-panel geometry chain are observed directly. The DRM chain observer exists only while its placeholder is mounted and is disconnected on cleanup.
- page-state and playlist-artwork subscriptions distinguish page/header/source replacement from ordinary track-row churn. Late artist images, reused page roots, and background-source child replacement still refresh their bridges; saturation catch-up remains unchanged.
- protected-video placement ignores scroll events from unrelated elements. Panel/ancestor scrolls, document scroll, resizing, and the existing local geometry observer retain their placement behavior.
- pending artwork preload handlers share one cancellation path used by image replacement, Canvas activation, clear, and destroy. Empty video buffers skip redundant `pause()`/`load()` calls; real streams are still stopped and detached.
- disabled dynamic background does not prefetch covers from song events. The splash is removed after its fade or immediately on hide and teardown.
- Canvas uses both existing structural pulses (including NPV mounted inside `#main-view`) plus events from only the currently selected video.
- palette variables/classes live on `.luminous-background-effects`, not `<html>`.
- gradient blur is painted on static inner surfaces while transforms animate outer wrappers; artwork/captured-video blur is similarly separated from Drift/Float motion through a shared media-stage wrapper.
- INFO logging is disabled by default to avoid console serialization cost in normal use; warnings/errors remain enabled.
- main-view ownership supports both the ID and data-testid hook. Global saturation does not force unchanged page consumers to rerun, and connected roots are not queried again on every pulse.
- Canvas/Cinema structural filters react to inserted/removed media structures, not arbitrary text/card changes inside an NPV/Cinema root.
- the playlist bridge refuses to mirror a header background onto that same header, preventing recursive gradients and a perpetual attribute-observer/frame loop.
- palette requests abort superseded image loads before sampling; actual artwork waits and pending swap frames share a cancellation path. The decoded preload cache is bounded to four entries/eight megapixels and cleared on destruction.
- adaptive palette transitions dissolve two fixed-profile scenes using opacity only. The outgoing scene is hidden/cleared after 700 ms; no registered colour-property or filter transition rerasterizes gradients on every intermediate frame.

## Profiling with diagnostics

Use **Luminous Settings → Advanced → Copy diagnostics**. The `performance` object includes counters for `domPulse` and `mainViewPulse`.

During an ad-block mutation storm, high `mutationBatches`/`observedRecords` values can be normal. What should remain bounded is `frames` and especially `dispatchedListeners`: coalesced processing should grow much more slowly than raw mutations. `ignoredMainViewRecords` confirms that the global pulse is not duplicating work owned by `MainViewPulse`. `saturatedFrames` means the bounded queue stopped retaining additional individual records; `fullSyncFrames` should remain much lower and represents the periodic catch-up used for eventual consistency.

When profiling in Chromium DevTools, distinguish:

- scripting: observer callbacks, selector queries, React state updates;
- rendering/style: relational selectors and global custom-property invalidation;
- painting: gradients, blur, `backdrop-filter`;
- compositing: transform animation and media layers.

A new optimization should target the measured category rather than blindly reducing visual settings.

## Performance validation scope

Keep disposable browser fixtures, profiling scripts, and logs outside the delivered project tree, as required by `AGENTS.md`. Compare the original snapshot and the changed source against the same DOM and event sequence. Useful checks are page queries/source-style reads during track-row churn, protected-placeholder rectangle reads during unrelated scrolls, and media reset calls for empty buffers. These are targeted operation counts, not an FPS benchmark or a guarantee for every desktop GPU.

Also test actual Blob-video capture/playback and clone cleanup, artwork buffer swaps, cancelled image loads, page navigation, late/replaced artist images, saturation catch-up, DRM slot restoration, and dynamic NPV cards. Test the Advanced switches independently, with the master off, and again after hot replacement. Profile the real Spotify desktop client before making GPU/raster-quality trade-offs; the local Chromium fixture does not reproduce its full renderer, DRM stack, display resolution, or driver.

Additional regression cases for the track-change fixes:

- source and target resolve to the same playlist header: no self-observation, recursive gradients, or repeated frame scheduling;
- twelve delayed palette requests are superseded before loading: only the current request reaches pixel analysis;
- a pending different cover is followed by the already cached/applied cover: the pending request must not win later;
- a track changes while the shared album artwork is loading: an unchanged image URL must not cancel palette work that React will not restart;
- rapid palette changes retain exactly two effect buffers, no colour/filter transitions, and one rendered scene after the dissolve;
- high-resolution preload entries respect the decoded-pixel budget, and background destruction drops all cached images;
- text/card churn in NPV does not rediscover media, while inserting/removing/moving videos and selected-video events still do;
- a main view with only the data-testid hook is owned by the page pulse; root replacement, hidden/resume catch-up, and global saturation remain consistent.

Keep trace comparisons at the same viewport, motion setting, source images, warm-cache state, and event sequence. Raster/style operation counts in a software-rendered local browser are evidence for those paths, not Spotify FPS or GPU-memory measurements.

## Validation order

For source changes:

1. format;
2. run `npm run typecheck`;
3. run `npm run lint:check`;
4. run `npm run build`;
5. manually test artwork/Canvas/protected video, track changes, navigation/scrolling, Settings, reduced motion, hide/show Spotify, and hot reinjection.

For package handoff archives, additionally validate `.packagemanifest.json` and `.packageshift` with `@streetraceing/package` when available. Reserved metadata must not be listed as project payload.

## Runtime debugging

Useful checks:

- `Luminous.Background.getType()` - `none`, `image`, or `canvas`;
- `Luminous.Canvas.get()` - selected Spotify source/mode/revision;
- `Luminous.Song.getSync()` - normalized current track;
- `Luminous.Settings.snapshot()` - effective settings;
- `Luminous.Diagnostics.toText()` - complete report including pulse counters and the matched `runtime.shellSelector`.

When `runtime.uiHealth` is `"booting"` and `runtime.shellSelector` is `null`, the user is almost certainly on a Spicetify build that predates the css-map entry for their Spotify version (Spotify 1.3.3 + Spicetify < 2.45.2 is the canonical recent case). The Player-based fallback inside `uiMountWatcher` will still promote `uiHealth` to `"ready"` after four seconds so the dynamic background renders, but the underlying css-map mismatch should be fixed by upgrading Spicetify.

INFO logs can be enabled temporarily through `Luminous.Logger.enableLevel('INFO')` when tracing lifecycle events. Keep them disabled during performance measurement.

## Compatibility philosophy

Spotify DOM is an unstable dependency. Prefer narrow reversible integration and graceful fallback. Every listener, observer, timer, animation frame, React root, and MediaStream must have an explicit cleanup path. Do not compensate a renderer problem with broad shell opacity/visibility rewrites.

## Startup and optimization checks

1. Delay React and the shell beyond three seconds. Confirm a single splash disappears and stays gone on late mount. Repeat with reduced motion, an initially hidden window and a hot reload.
2. Compare `Luminous.Diagnostics.get().performance.mainViewPulse` before and after recycling track rows on a settled playlist. Only `ignoredRowRecords` and the raw observation counters should grow for ordinary row-only batches within the scan limit. Insert a video and replace the page to check synchronization still runs.
3. Scroll the main view and both sidebars. Check motion resumes after scrolling, including when disabling the master mid-scroll. Check a card transition with Instant hover on and off.
4. Save mixed choices, disable the master, restart, and enable it again. Confirm the choices survive a preset change and Reset restores the defaults.
5. Overflow the 64-record queue twice within 750 ms, placing a route replacement last. Confirm page state catches up without any further mutation.
