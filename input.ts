import { cdpEvaluate, cdpSend } from "./evaluate";
import { focus } from "./dom";

export { focus };

export interface InputOptions {
  selector?: string;
}

export async function submitForm(cdp: any): Promise<void> {
  await cdpEvaluate(cdp, `
    (() => {
      const isVisible = (e) => {
        try {
          if (!e || !e.isConnected) return false;
          if (e.type === 'hidden') return false;
          const style = window.getComputedStyle(e);
          return style.display !== 'none' && style.visibility !== 'hidden';
        } catch(err) { return true; }
      };

      const inputEl = Array.from(document.querySelectorAll('textarea, input[name="q"], [role="textbox"]')).find(isVisible) || document.activeElement;
      
      if (inputEl) {
        try { inputEl.focus(); } catch(e) {}

        const form = inputEl.closest ? inputEl.closest('form') : null;
        if (form) {
          const submitBtn = form.querySelector('button[type="submit"], button[aria-label*="Search"], button[aria-label*="Cari"], button[aria-label*="search"], [role="button"][aria-label*="Search"]');
          if (submitBtn && isVisible(submitBtn)) {
            try { submitBtn.click(); return; } catch(e) {}
          }
          try { form.requestSubmit(); return; } catch (e) { try { form.submit(); return; } catch (e2) {} }
        }

        try {
          inputEl.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true }));
          inputEl.dispatchEvent(new KeyboardEvent("keypress", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true }));
          inputEl.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true }));
        } catch(e) {}
      }
    })()
  `);
}

export async function pressEnterKey(cdp: any, selector?: string): Promise<void> {
  const targetSelector = selector || '[role="textbox"], textarea[name="q"], textarea, input[name="q"], input';
  await clickTarget(cdp, targetSelector);

  await cdpSend(cdp, "Input.dispatchKeyEvent", {
    type: "keyDown",
    windowsVirtualKeyCode: 13,
    key: "Enter",
    code: "Enter",
    // text: "\r",
    // unmodifiedText: "\r",
  });
  // await cdpSend(cdp, "Input.dispatchKeyEvent", {
  //   type: "char",
  //   windowsVirtualKeyCode: 13,
  //   key: "Enter",
  //   code: "Enter",
  //   text: "\r",
  //   unmodifiedText: "\r",
  // });
  await cdpSend(cdp, "Input.dispatchKeyEvent", {
    type: "keyUp",
    windowsVirtualKeyCode: 13,
    key: "Enter",
    code: "Enter",
  });

  await submitForm(cdp);
}

export async function clickTarget(cdp: any, selector?: string): Promise<boolean> {
  const pos = await focus(cdp, selector);
  if (pos && typeof pos.x === "number" && typeof pos.y === "number") {
    await cdpSend(cdp, "Input.dispatchMouseEvent", { type: "mousePressed", x: pos.x, y: pos.y, button: "left", clickCount: 1 });
    await cdpSend(cdp, "Input.dispatchMouseEvent", { type: "mouseReleased", x: pos.x, y: pos.y, button: "left", clickCount: 1 });
    return true;
  }
  return false;
}

export async function clearInput(cdp: any, selector?: string): Promise<void> {
  const targetSelector = selector || '[role="textbox"], textarea[name="q"], textarea, input[name="q"]';
  await cdpEvaluate(cdp, `
    (() => {
      const sel = ${JSON.stringify(targetSelector)};
      const els = Array.from(document.querySelectorAll(sel));
      const el = els.find(e => {
        try {
          if (!e || !e.isConnected) return false;
          if (e.type === 'hidden') return false;
          const style = window.getComputedStyle(e);
          if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
          return true;
        } catch (err) {
          return true;
        }
      }) || els[0] || document.activeElement;

      if (el) {
        try { (el as HTMLElement).focus(); } catch (e) {}
        if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
          (el as HTMLInputElement).value = '';
        } else if (el.getAttribute('contenteditable') === 'true' || el.getAttribute('role') === 'textbox') {
          el.innerHTML = '';
          el.textContent = '';
        }
      }
    })()
  `);
}

export async function insertText(cdp: any, text: string, selector?: string): Promise<void> {
  const targetSelector = selector || '[role="textbox"], textarea[name="q"], textarea[aria-label="Search"], textarea, input[name="q"], input';
  
  // Pastikan elemen target fokus terlebih dahulu
  await focus(cdp, targetSelector);

  // Kirim via CDP Input.insertText
  await cdpSend(cdp, "Input.insertText", { text });

  // Verifikasi DOM activeElement terisi. Jika belum (misal di contenteditable div Google), isi via DOM event secara langsung.
  await cdpEvaluate(cdp, `
    (() => {
      const textToSet = ${JSON.stringify(text)};
      const el = document.activeElement || document.querySelector('[role="textbox"], textarea[name="q"], textarea, input[name="q"]');
      if (!el) return;
      const currentVal = el.value || el.textContent || el.innerText || '';
      if (!currentVal || currentVal.trim() === '') {
        if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
          (el as HTMLInputElement).value = textToSet;
        } else {
          el.textContent = textToSet;
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    })()
  `);
}

export async function fillAndSubmit(
  cdp: any,
  text: string,
  opts: InputOptions = {}
): Promise<void> {
  // Clear input dulu, baru click fisis CDP agar kursor dipastikan 100% aktif saat insertText
  await clearInput(cdp, opts.selector);
  await clickTarget(cdp, opts.selector);
  await insertText(cdp, text);
  await pressEnterKey(cdp);
}
