import { statusBarColors } from "./theme_model.js";

export function createStatusBar({ windowObject, documentObject }) {
  const host = windowObject?.navigator?.userAgent?.match(/Lazycat_(101|103)/)?.[1];
  if (!host || windowObject.top !== windowObject) return null;

  const root = documentObject.documentElement;
  const darkMode = host === "101" ? windowObject.matchMedia?.("(prefers-color-scheme: dark)") : null;
  let generation = 0;
  let active = false;

  const setBackdrop = (color) => {
    root.toggleAttribute("data-status-bar-backdrop", Boolean(color));
    if (color) root.style.setProperty("--status-bar-backdrop", color);
    else root.style.removeProperty("--status-bar-backdrop");
  };

  const androidNightMode = () => {
    if (darkMode?.matches) return true;
    try {
      return windowObject.LzcClientBridgeNative?.GetCurrentTheme?.() === "dark";
    } catch {
      return false;
    }
  };

  const send = (style) => {
    if (host === "103") {
      const bridge = windowObject.webkit?.messageHandlers?.SetStatusBarStyle;
      return bridge?.postMessage ? bridge.postMessage({ params: [style] }) : false;
    }
    const bridge = windowObject.lzc_status_bar;
    if (bridge?.SetStatusBarStyle) return bridge.SetStatusBarStyle(style);
    if (!bridge?.SetStatusBarColor) return false;
    // Android derives icon contrast from RGB but paints the full #AARRGGBB.
    // Keep both system bars transparent so the actual page shows through.
    return bridge.SetStatusBarColor(style === "white" ? "#00000000" : "#00FFFFFF");
  };

  return {
    darkMode,
    async sync(background) {
      if (documentObject.hidden || !background) return;
      const current = ++generation;
      const { style, fallback } = statusBarColors(background);
      // A page can leave while WebKit is still resolving postMessage.
      active = true;
      let supported = false;
      try {
        supported = (await send(style)) !== false;
      } catch {
        // A host can reject an optional bridge call during navigation.
      }
      if (current !== generation) return;
      // The Android color bridge reports success but ignores requests in night
      // mode. Only shade a light theme when the host keeps white icons.
      if (host === "101" && !windowObject.lzc_status_bar?.SetStatusBarStyle && androidNightMode()) {
        setBackdrop(style === "black" ? "linear-gradient(#0009 70%, transparent)" : null);
        return;
      }
      setBackdrop(supported ? null : fallback);
    },
    async reset() {
      if (!active) return;
      active = false;
      generation++;
      setBackdrop(null);
      try {
        await send("auto");
      } catch {
        // The hosting view may already be gone.
      }
    },
  };
}
