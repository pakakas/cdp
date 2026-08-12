import { cdpEvaluate, cdpSend } from "./evaluate";

export async function focus(cdp: any, selector?: string): Promise<boolean> {
  const targetSelector = selector || '[role="textbox"], textarea[name="q"], textarea[aria-label="Search"], textarea[title="Search"], textarea, input[name="q"], [role="combobox"], input';
  const pos = await cdpEvaluate(cdp, `
    (() => {
      const isVisible = (el) => {
        try {
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
          const r = el.getBoundingClientRect();
          if (r.width > 0 || r.height > 0 || el.offsetWidth > 0 || el.offsetHeight > 0) return true;
          // Fallback aman untuk tab background / window minimized
          return el.isConnected && style.display !== 'none';
        } catch (e) {
          return true;
        }
      };

      const findTarget = (sel) => {
        const els = document.querySelectorAll(sel);
        for (const el of els) {
          if (isVisible(el)) {
            const r = el.getBoundingClientRect();
            return { el, r };
          }
        }
        return els[0] ? { el: els[0], r: els[0].getBoundingClientRect() } : null;
      };

      const found = findTarget(${JSON.stringify(targetSelector)});
      if (!found) return null;
      const { el, r } = found;

      try {
        (el as HTMLElement).focus();

        // Atur Selection Range secara murni pada elemen target yang fokus
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
          try {
            const inputEl = el;
            const len = inputEl.value ? inputEl.value.length : 0;
            inputEl.setSelectionRange(len, len);
          } catch (e) {}
        } else if (el.getAttribute('contenteditable') === 'true' || el.getAttribute('role') === 'textbox') {
          try {
            const range = document.createRange();
            range.selectNodeContents(el);
            range.collapse(false);
            const sel = window.getSelection();
            if (sel) {
              sel.removeAllRanges();
              sel.addRange(range);
            }
          } catch (e) {}
        }
        return { x: Math.round(r.left + (r.width || 100) / 2), y: Math.round(r.top + (r.height || 100) / 2) };
      } catch (e) {}
      return null;
    })()
  `);

  if (pos && typeof pos.x === "number" && typeof pos.y === "number") {
    try {
      await cdpSend(cdp, "Input.dispatchMouseEvent", { type: "mousePressed", x: pos.x, y: pos.y, button: "left", clickCount: 1 });
      await cdpSend(cdp, "Input.dispatchMouseEvent", { type: "mouseReleased", x: pos.x, y: pos.y, button: "left", clickCount: 1 });
    } catch (e) {}
  }

  return !!pos;
}

export async function readActiveElementValue(cdp: any): Promise<string> {
  const val: string = await cdpEvaluate(cdp, `
    (() => {
      const el = document.activeElement;
      if (!el) throw new Error("readActiveElementValue: no activeElement");
      return el.value || el.textContent || el.innerText;
    })()
  `);
  return val;
}
