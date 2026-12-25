# Luminous - quick guide

Open **Luminous Settings** in Spotify.

- **Presets** - ready-made profiles.
- **Appearance** - background, Canvas/artwork, blur, brightness, surface opacity, and adaptive-light strength.
- **Motion** - Still / Drift / Float, speed, and Reduce motion.
- **Advanced** - Spotify optimizations and diagnostics.

In `2.2.3` the visual pipeline is intentionally reduced to the proven stable path: parallax, Orbit, grain/vignette/detail-quality, and configurable cross-fade from the previous refactor were removed to eliminate track-change interface flicker.

- Protected long-form NPV video uses the original Spotify video element directly as the background instead of DRM-incompatible stream capture; Spotify's main shell stays above the promoted video, the right sidebar keeps native scrolling/clipping, and the vacated video slot keeps its size with the current artwork as a placeholder.

### Full-length music videos

In Appearance → **Music video background**, choose **Video** to use the original video in the shared background with an artwork placeholder in NPV, or **Artwork** to keep the video in its panel and show the cover behind the UI. Requires **Background source → Auto**. The preference is saved and applies immediately; short Canvas loops are unaffected.

### Spotify optimizations

**Luminous Settings → Advanced** offers three options enabled by default.

- **Optimize track lists** skips redundant theme updates when Spotify recycles track rows.
- **Pause effects while scrolling** freezes ambient motion during scrolling in the main view and sidebars. Music and video keep playing.
- **Instant hover** removes transitions on track rows, library items and cards.

Turn off individual options or use **Spotify optimizations** to disable all three while retaining your choices. Settings apply immediately and survive restarts and preset changes. **Reset** restores all theme defaults.

The startup screen appears once. **Motion → Reduce motion** and the system reduced-motion preference both disable its animation.
