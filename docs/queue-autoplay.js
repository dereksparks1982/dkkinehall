/* DK Kinehall shared Open / Up Next behavior.
 * Pure playback planning, used by both the web player and standalone host.
 * No browser APIs or dependencies.
 */
(function(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DKQueueAutoplay = api;
})(typeof window !== "undefined" ? window : globalThis, function() {
  "use strict";
  function plan(mode, currentIndex, queueLength, playing) {
    if (!["open", "queue", "restore", "play-now"].includes(mode)) {
      throw new TypeError("Unknown file-open mode");
    }
    const hasCurrent = currentIndex >= 0 && currentIndex < queueLength;
    const startNow = mode === "play-now" || (mode === "open" && !playing);
    const restorePaused = mode === "restore" && !hasCurrent;
    // New Up Next entries always go immediately after the active item.
    // Explicit Library Play always starts now; Open elsewhere preserves its
    // previous noninterrupting behavior. A restore
    // without a current item remains paused, as before.
    const insertAt = mode==="restore"&&hasCurrent ? queueLength :
      hasCurrent ? currentIndex+1 : 0;
    return Object.freeze({
      insertAt,
      activate: startNow || restorePaused,
      autoplay: startNow
    });
  }
  return Object.freeze({plan});
});
