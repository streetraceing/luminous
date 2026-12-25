// Both page bridges and the track-list filter must agree on structural changes.
export const PLAYLIST_STRUCTURE_SELECTOR = [
  '.main-view-container',
  '.before-scroll-node',
  '[data-testid="playlist-page"]',
  '[data-testid="playlist-tracklist"]',
  '[data-testid="entity-header"]',
].join(',');

export const MAIN_VIEW_STATE_SELECTOR = [
  '[data-testid="playlist-page"]',
  '[data-testid="playlist-tracklist"]',
  '.marketplace-content',
  '#searchPage',
  'section[data-testid="episode"]',
  'section[data-test-uri^="spotify:artist:"]',
  'section[data-testid="home-page"]',
  'div[data-testid="test-ref-div"]',
  '[data-testid="entity-header"]',
].join(',');
