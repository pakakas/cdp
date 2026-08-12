import { waitForSelector } from "./wait-selector";

/**
 * Generic CDP helper untuk mendengarkan event navigasi / DOM update murni via CDP Event & MutationObserver (tanpa setTimeout).
 */
export async function waitForLoad(
  cdp: any,
  opts: { events?: string[]; selector?: string } = {}
): Promise<void> {
  // 1. Jika ada selector spesifik, delegasikan ke helper generic waitForSelector (MutationObserver)
  if (opts.selector) {
    await waitForSelector(cdp, opts.selector);
    return;
  }

  const targetEvents = new Set(
    opts.events ?? [
      "Page.loadEventFired",
      "Page.frameStoppedLoading",
      "DOM.documentUpdated",
      "DOM.childNodeCountUpdated",
      "Network.loadingFinished"
    ]
  );

  const ws = cdp.ws || cdp;

  // 2. Murni event-driven via WebSocket listener CDP
  if (!ws || typeof ws.addEventListener !== "function") return;

  try {
    if (typeof cdp.send === "function") {
      await cdp.send("Page.enable", {});
      await cdp.send("DOM.enable", {});
      await cdp.send("Network.enable", {});
    }
  } catch {}

  return new Promise<void>((resolve) => {
    const handler = (e: MessageEvent) => {
      try {
        const data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        if (data?.method && targetEvents.has(data.method)) {
          ws.removeEventListener("message", handler);
          resolve();
        }
      } catch {}
    };

    ws.addEventListener("message", handler);
  });
}
