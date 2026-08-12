/**
 * Generic CDP helper untuk menunggu ketersediaan / perubahan elemen DOM tertentu via MutationObserver
 */
export async function waitForSelector(
  cdp: any,
  selector: string,
  opts: { mode?: "added" | "removed" | "text_changed" } = {}
): Promise<boolean> {
  if (!cdp || typeof cdp.evaluate !== "function") return false;

  const mode = opts.mode || "added";
  const expr = `
    new Promise((resolve) => {
      const mode = ${JSON.stringify(mode)};
      const targetSelector = ${JSON.stringify(selector)};
      const check = () => document.querySelector(targetSelector);
      
      const existing = check();
      if (mode === "added" && existing) return resolve(true);
      if (mode === "removed" && !existing) return resolve(true);

      const observer = new MutationObserver(() => {
        const el = check();
        if (mode === "added" && el) {
          observer.disconnect();
          resolve(true);
        } else if (mode === "removed" && !el) {
          observer.disconnect();
          resolve(true);
        } else if (mode === "text_changed" && el && el.textContent?.trim()) {
          observer.disconnect();
          resolve(true);
        }
      });

      observer.observe(document.body || document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true
      });
    })
  `;

  return (await cdp.evaluate(expr)) ?? false;
}
