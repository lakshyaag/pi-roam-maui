// Mobile PWA polish for Maui:
// 1. Keep <meta name="theme-color"> synced to Maui's actual title-bar surface
//    (--maui-bg-panel: #ffffff light / #191919 dark) across theme changes and
//    standalone PWA resume, and ensure iOS status-bar meta is present.
// 2. On iOS Safari standalone PWA (which ignores interactive-widget=resizes-content),
//    mirror visualViewport height/offset while the software keyboard is open and
//    the page is not pinch-zoomed, keeping the header and composer visible.

const LIGHT_BAR = "#ffffff";
const DARK_BAR = "#191919";
const KEYBOARD_THRESHOLD_PX = 100;

function isDarkMode(): boolean {
  const explicit = document.documentElement.dataset.colorScheme;
  if (explicit === "dark") return true;
  if (explicit === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function watchPwa(): () => void {
  const controller = new AbortController();
  const { signal } = controller;

  // --- 1. Theme-color & iOS status bar sync ---
  const themeMeta = document.createElement("meta");
  themeMeta.name = "theme-color";
  themeMeta.dataset.tkMauiThemeColor = "";

  let addedStatusBarMeta: HTMLMetaElement | null = null;
  if (!document.head.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')) {
    const statusMeta = document.createElement("meta");
    statusMeta.name = "apple-mobile-web-app-status-bar-style";
    statusMeta.content = "default";
    statusMeta.dataset.tkMauiStatusBar = "";
    document.head.append(statusMeta);
    addedStatusBarMeta = statusMeta;
  }

  function syncThemeColor() {
    const color = isDarkMode() ? DARK_BAR : LIGHT_BAR;
    if (themeMeta.content !== color) themeMeta.content = color;
    // Keep Maui's meta first in <head> so iOS Safari and Android Chrome pick it
    // ahead of Pi Roam's default #fcfcfc / #1b1b1b tags.
    if (document.head.firstElementChild !== themeMeta) {
      document.head.prepend(themeMeta);
    }
  }

  syncThemeColor();

  const colorSchemeMedia = window.matchMedia("(prefers-color-scheme: dark)");
  colorSchemeMedia.addEventListener("change", syncThemeColor, { signal });

  const rootObserver = new MutationObserver(syncThemeColor);
  rootObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-color-scheme"],
  });

  // Re-sync when a standalone PWA resumes from background / bfcache.
  window.addEventListener("pageshow", syncThemeColor, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.visibilityState === "visible") syncThemeColor();
    },
    { signal },
  );

  // --- 2. iOS Safari visualViewport keyboard containment ---
  const coarseMedia = window.matchMedia("(pointer: coarse)");
  const vv = window.visualViewport;
  let raf = 0;

  function clearKeyboardViewport() {
    const root = document.documentElement;
    if (root.hasAttribute("data-tk-maui-vv-kb")) {
      delete root.dataset.tkMauiVvKb;
      root.style.removeProperty("--tk-maui-vvh");
      root.style.removeProperty("--tk-maui-vvt");
    }
  }

  function updateKeyboardViewport() {
    raf = 0;
    if (!vv || !coarseMedia.matches) {
      clearKeyboardViewport();
      return;
    }
    // Never interfere with pinch-zoom.
    if (vv.scale > 1.01) {
      clearKeyboardViewport();
      return;
    }
    // Only engage when visualViewport is significantly shorter than innerHeight
    // (iOS Safari overlay keyboard). On Android with interactive-widget=resizes-content,
    // innerHeight already shrinks with the keyboard so this stays a no-op.
    const diff = window.innerHeight - vv.height;
    if (diff > KEYBOARD_THRESHOLD_PX) {
      const root = document.documentElement;
      root.dataset.tkMauiVvKb = "";
      root.style.setProperty("--tk-maui-vvh", `${Math.round(vv.height)}px`);
      root.style.setProperty("--tk-maui-vvt", `${Math.max(0, Math.round(vv.offsetTop))}px`);
    } else {
      clearKeyboardViewport();
    }
  }

  function scheduleKeyboardUpdate() {
    if (!raf) raf = requestAnimationFrame(updateKeyboardViewport);
  }

  if (vv) {
    vv.addEventListener("resize", scheduleKeyboardUpdate, { signal });
    vv.addEventListener("scroll", scheduleKeyboardUpdate, { signal });
    window.addEventListener("orientationchange", scheduleKeyboardUpdate, { signal });
    document.addEventListener("focusin", scheduleKeyboardUpdate, { signal });
    document.addEventListener("focusout", scheduleKeyboardUpdate, { signal });
    coarseMedia.addEventListener("change", scheduleKeyboardUpdate, { signal });
  }

  return () => {
    controller.abort();
    rootObserver.disconnect();
    if (raf) cancelAnimationFrame(raf);
    clearKeyboardViewport();
    themeMeta.remove();
    addedStatusBarMeta?.remove();
  };
}
