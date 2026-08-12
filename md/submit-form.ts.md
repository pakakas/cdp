export type FillEvalResult = {
  success: boolean;
  error?: string;
  inputPos?: { x: number; y: number } | null;
  sendBtnPos?: { x: number; y: number } | null;
};

/**
 * Eksekusi submit via CDP native input, berdasarkan hasil deteksi dari
 * dom-script.ts. Ini SATU-SATUNYA tempat submit terjadi — kalau sendBtnPos
 * ada, klik itu SAJA; kalau tidak, fallback ke Enter key SAJA. Jangan
 * pernah dua-duanya, itu penyebab prompt ke-submit dobel.
 */
export async function submitViaNativeInput(
  cdp: CDPClient,
  evalResult: FillEvalResult,
  prompt: string,
  cdpSend: (cdp: CDPClient, method: string, params: any) => Promise<any>,
  cdpEvaluate: (cdp: CDPClient, expr: string) => Promise<any>
): Promise<void> {
  if (!evalResult?.inputPos) return;

  try {
    const { x, y } = evalResult.inputPos;

    // Klik native ke posisi input HANYA untuk fokus engine-level (trusted).
    // TIDAK insertText lagi di sini — dom-script.ts sudah mengisi value
    // via JS. Kalau di-insertText ulang, teksnya ke-ketik dobel di atas
    // value yang sudah ada.
    await cdpSend(cdp, "Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await cdpSend(cdp, "Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });

    // SATU aksi submit: klik tombol Send kalau posisinya ada,
    // kalau tidak baru fallback ke Enter key.
    if (evalResult.sendBtnPos) {
      const { x: bx, y: by } = evalResult.sendBtnPos;
      console.log('[Search Google Adapter] 🚀 Submitting via Send button click (native).');
      await cdpSend(cdp, "Input.dispatchMouseEvent", { type: "mousePressed", x: bx, y: by, button: "left", clickCount: 1 });
      await cdpSend(cdp, "Input.dispatchMouseEvent", { type: "mouseReleased", x: bx, y: by, button: "left", clickCount: 1 });
      return;
    }

    // Verifikasi dulu fokus beneran di input sebelum kirim Enter,
    // biar nggak nyasar ke elemen lain.
    const isFocusedOnInput = await cdpEvaluate(cdp, `
      (() => {
        const active = document.activeElement;
        if (!active) return false;
        return active.tagName === 'TEXTAREA' || 
               active.tagName === 'INPUT' || 
               active.getAttribute('contenteditable') === 'true';
      })()
    `);

    if (isFocusedOnInput) {
      console.log('[Search Google Adapter] ⌨️ Send button not found — submitting via Enter key (native) instead.');
      await cdpSend(cdp, "Input.dispatchKeyEvent", {
        type: "keyDown",
        windowsVirtualKeyCode: 13,
        key: "Enter",
        code: "Enter",
        text: "\r",
        unmodifiedText: "\r",
      });
      await cdpSend(cdp, "Input.dispatchKeyEvent", {
        type: "keyUp",
        windowsVirtualKeyCode: 13,
        key: "Enter",
        code: "Enter",
      });
    } else {
      console.warn('[Search Google Adapter] ⚠️ No send button and input not focused — submit skipped to avoid misfire.');
    }
  } catch (err: any) {
    console.warn(`[Search Google Adapter] ⚠️ Failed executing CDP native mouse click / Enter key event: ${err.message}`);
  }
}