import { cdpSend, cdpEvaluate } from "./evaluate";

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
  cdp: any,
  evalResult: FillEvalResult,
  prompt: string,
  opts: any = {}
): Promise<void> {
  const { logToFile } = require("../mt-infer/logger");
  logToFile("INFO", "[submitViaNativeInput] fill Start", { adapterName: opts?.adapterName, promptLength: prompt?.length || 0 });
  // Masukkan teks prompt secara native via CDP Input.insertText (1x fill)
  await cdpSend(cdp, "Input.insertText", { text: prompt });

  try {
    const { logToFile } = await import("../mt-infer/logger");
    logToFile("INFO", "[submitViaNativeInput] clicked", { adapterName: opts?.adapterName, target: "input_focus", pos: evalResult.inputPos });
    logToFile("INFO", "[submitViaNativeInput] filled", { adapterName: opts?.adapterName, method: "cdp_native_insert_text", promptLength: prompt.length });
  } catch (e: any) {
    console.error("[submit-form logger error]", e?.message || e);
  }

  try {
    // SATU aksi submit: klik tombol Send kalau posisinya ada,
    // kalau tidak baru fallback ke Enter key.
    if (evalResult.sendBtnPos) {
      const { x: bx, y: by } = evalResult.sendBtnPos;
      console.log('[submitViaNativeInput] 🚀 Submitting via Send button click (native).');

      try {
        const { logToFile } = await import("../mt-infer/logger");
        logToFile("INFO", "[submitViaNativeInput] submit Start", { adapterName: opts?.adapterName, method: "send_button_click", pos: evalResult.sendBtnPos });
      } catch {}

      await cdpSend(cdp, "Input.dispatchMouseEvent", { type: "mousePressed", x: bx, y: by, button: "left", clickCount: 1 });
      await cdpSend(cdp, "Input.dispatchMouseEvent", { type: "mouseReleased", x: bx, y: by, button: "left", clickCount: 1 });

      try {
        const { logToFile } = await import("../mt-infer/logger");
        logToFile("INFO", "[submitViaNativeInput] clicked", { adapterName: opts?.adapterName, target: "send_button", pos: evalResult.sendBtnPos });
        logToFile("INFO", "[submitViaNativeInput] submited", { adapterName: opts?.adapterName, method: "button_click" });
      } catch {}

      return;
    }

    console.log('[submitViaNativeInput] ⌨️ Submitting via Enter key (native).');

    try {
      const { logToFile } = await import("../mt-infer/logger");
      logToFile("INFO", "[submitViaNativeInput] submit Start", { adapterName: opts?.adapterName, method: "enter_key" });
    } catch {}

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

    try {
      const { logToFile } = await import("../mt-infer/logger");
      logToFile("INFO", "[submitViaNativeInput] submited", { adapterName: opts?.adapterName, method: "enter_key" });
    } catch {}
  } catch (err: any) {
    console.warn(`[Search Google Adapter] ⚠️ Failed executing CDP native mouse click / Enter key event: ${err.message}`);
  }
}