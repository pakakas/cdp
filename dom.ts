import { cdpEvaluate, cdpSend } from "./evaluate";

export async function focus(cdp: any, selector?: string): Promise<boolean> {
  const targetSelector = selector || '[role="textbox"], textarea[name="q"], textarea[aria-label="Search"], textarea[title="Search"], textarea, input[name="q"], [role="combobox"], input';
  const pos = await cdpEvaluate(cdp, `
    (() => {
      const isVisible = (el) => {
        try {
          if (!el || !el.isConnected) return false;
          if (el.type === 'hidden') return false;
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
          return true;
        } catch (e) {
          return true;
        }
      };

      const findTarget = (sel) => {
        const els = Array.from(document.querySelectorAll(sel));
        const visible = els.find(e => {
          try {
            const r = e.getBoundingClientRect();
            return (r.width > 0 && r.height > 0) || (e.offsetWidth > 0 && e.offsetHeight > 0);
          } catch (err) {
            return false;
          }
        });
        const target = visible || els[0];
        return target ? { el: target, r: target.getBoundingClientRect() } : null;
      };

      const found = findTarget(${JSON.stringify(targetSelector)});
      if (!found) return null;
      const { el, r } = found;

      try {
        try { el.scrollIntoView({ block: 'center' }); } catch(e){}
        el.focus();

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
        const updatedRect = el.getBoundingClientRect();
        return { x: Math.round(updatedRect.left + (updatedRect.width || 100) / 2), y: Math.round(updatedRect.top + (updatedRect.height || 100) / 2) };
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

  return pos && typeof pos.x === "number" && typeof pos.y === "number" ? { x: pos.x, y: pos.y } : null;
}

export async function readActiveElementValue(cdp: any, selector?: string): Promise<string> {
  const targetSelector = selector || '[role="textbox"], textarea[name="q"], textarea[aria-label="Search"], textarea, input[name="q"], input';
  const val: string = await cdpEvaluate(cdp, `
    (() => {
      const isVisible = (e) => {
        try {
          if (!e || !e.isConnected) return false;
          if (e.type === 'hidden') return false;
          const style = window.getComputedStyle(e);
          if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
          return true;
        } catch (err) {
          return true;
        }
      };

      const els = Array.from(document.querySelectorAll(${JSON.stringify(targetSelector)}));
      const active = document.activeElement;
      const getValue = (el) => {
        if (!el) return "";
        const valProp = ('value' in el && typeof el.value === 'string') ? el.value : '';
        const textProp = (el.innerText || el.textContent || '').trim();
        return valProp && valProp.length > 0 ? valProp : textProp;
      };

      // 1. Cek document.activeElement jika ada di els
      if (active && els.includes(active)) {
        const activeVal = getValue(active);
        if (activeVal && activeVal.length > 0) return activeVal;
      }

      // 2. Cari elemen manapun yang nilainya sudah terisi
      for (const e of els) {
        if (!isVisible(e)) continue;
        const v = getValue(e);
        if (v && v.length > 0) return v;
      }

      // 3. Fallback elemen visible pertama
      const el = els.find(isVisible) || els[0] || null;
      return getValue(el);
    })()
  `);
  return val ?? "";
}
