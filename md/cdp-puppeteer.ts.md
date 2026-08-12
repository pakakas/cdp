import puppeteer from "puppeteer-core";
import evaluate from "./evaluate";

export { evaluate };

export function create(ws: WebSocket) {
  return {
    ws,
    evaluate: (expression: string) => evaluate(ws, expression),
    fillAndSubmit: (opts: { inputSelector: string; submitSelector: string; text: string; mode?: "insertText" | "innerHTML"; debug?: boolean }) => {
      const mode = opts.mode || "insertText";
      const debug = !!opts.debug;
      const expr = `(async () => {
        // Guard fungsional: kalau lagi ada submit yang berjalan, tolak
        // request baru daripada submit dobel/triple.
        if (window.__cdp_sending) {
          console.warn('[CDP fillAndSubmit] 🛑 Already sending, rejecting re-entrant call.');
          return { success: false, error: 'already_sending' };
        }
        window.__cdp_sending = true;

        try {

        const debug = ${JSON.stringify(debug)};

        async function waitForElement(selector, timeoutMs = 2500) {
          const startTime = Date.now();
          while (Date.now() - startTime < timeoutMs) {
            const el = document.querySelector(selector);
            if (el) return el;
            await new Promise(r => setTimeout(r, 50));
          }
          return null;
        }

        function findVisibleInput(selector) {
          // 1. Utamakan selector spesifik input pencarian utama
          const primary = document.querySelector('textarea[name="q"], textarea[data-xid="input-plate-textarea"], input[name="q"]');
          if (primary) {
            const r = primary.getBoundingClientRect();
            const style = window.getComputedStyle(primary);
            if (r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none') {
              if (debug) console.log("[CDP fillAndSubmit] 🎯 Selected primary search input element:", primary.tagName);
              return primary;
            }
          }

          // 2. Cek elemen yang sedang aktif / terfokus
          if (document.activeElement && (document.activeElement.tagName === "TEXTAREA" || document.activeElement.tagName === "INPUT")) {
            return document.activeElement;
          }

          const els = Array.from(document.querySelectorAll(selector));
          if (debug) console.log("[CDP fillAndSubmit] 📊 Total candidate elements matched for selector:", els.length);
          const visible = [];
          for (let i = 0; i < els.length; i++) {
            const el = els[i];
            const r = el.getBoundingClientRect();
            const style = window.getComputedStyle(el);
            const isVisible = r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
            if (debug) console.log("[CDP fillAndSubmit] 🔬 Candidate #" + (i+1) + ":", el.tagName, { class: el.className, width: Math.round(r.width), height: Math.round(r.height), top: Math.round(r.top), left: Math.round(r.left), visible: isVisible });
            if (isVisible) {
              visible.push({ el, area: r.width * r.height, top: r.top });
            }
          }
          if (visible.length > 0) {
            visible.sort((a, b) => b.area - a.area);
            if (debug) console.log("[CDP fillAndSubmit] 🏆 Selected largest visible element:", visible[0].el.tagName, { class: visible[0].el.className, area: Math.round(visible[0].area) });
            return visible[0].el;
          }
          const fallback = document.querySelector('textarea, input[type="text"], input[name="q"], [contenteditable="true"]');
          if (fallback) {
            if (debug) console.log("[CDP fillAndSubmit] ⚠️ Using fallback visible element:", fallback.tagName);
            return fallback;
          }
          return document.querySelector(selector);
        }

        if (debug) console.log("[CDP fillAndSubmit] 🔍 Step 1: Searching visible input element for selector:", ${JSON.stringify(opts.inputSelector)});
        const input = findVisibleInput(${JSON.stringify(opts.inputSelector)});
        if (!input) {
          if (debug) console.warn("[CDP fillAndSubmit] 🛑 Step 1 Failed: Visible input element not found!");
          return false;
        }

        const rect = input.getBoundingClientRect();
        if (debug) console.log("[CDP fillAndSubmit] ✍️ Step 2: Target input element locked:", input.tagName, { id: input.id, class: input.className, rect: { x: Math.round(rect.left), y: Math.round(rect.top), w: Math.round(rect.width), h: Math.round(rect.height) } });
        
        try { input.scrollIntoView({ block: 'center', inline: 'center' }); } catch (e) {}
        input.focus();
        try { input.click(); } catch (e) {}
        if (debug) console.log("[CDP fillAndSubmit] 🎯 Step 3: Input element focused & clicked.");

        const safeText = ${JSON.stringify(opts.text)};
        console.log("[CDP fillAndSubmit] 📝 Preparing to fill input with text length:", safeText.length, "Preview:", JSON.stringify(safeText.slice(0, 100)));

        if (input.tagName === "TEXTAREA" || input.tagName === "INPUT") {
          try {
            const proto = Object.getPrototypeOf(input);
            const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set || Object.getOwnPropertyDescriptor(input, 'value')?.set;
            if (setter) {
              setter.call(input, safeText);
              console.log("[CDP fillAndSubmit] ⚡ Native value setter invoked successfully.");
            } else {
              input.value = safeText;
              console.log("[CDP fillAndSubmit] ⚡ Direct property value assigned successfully.");
            }
          } catch (e) {
            input.value = safeText;
            console.log("[CDP fillAndSubmit] ⚠️ Fallback direct property value assigned after error:", e.message);
          }
        } else {
          input.textContent = safeText;
          input.innerText = safeText;
          console.log("[CDP fillAndSubmit] ⚡ textContent & innerText assigned to contenteditable.");
        }

        if (${JSON.stringify(mode)} === "insertText") {
          try {
            document.execCommand("selectAll", false, null);
            document.execCommand("delete", false, null);
            document.execCommand("insertText", false, safeText);
            console.log("[CDP fillAndSubmit] ⚡ execCommand insertText executed successfully.");
          } catch (e) {
            console.warn("[CDP fillAndSubmit] ⚠️ execCommand error:", e.message);
          }
        }

        const currentVal = input.tagName === "TEXTAREA" || input.tagName === "INPUT" ? input.value : input.textContent;
        console.log("[CDP fillAndSubmit] ✅ Post-fill verification | Input value length:", (currentVal || "").length, "Chars | Value Sample:", JSON.stringify((currentVal || "").slice(0, 100)));

        input.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType: "insertText", data: safeText }));
        input.dispatchEvent(new InputEvent("input", { bubbles: true, cancelable: true, inputType: "insertText", data: safeText }));
        input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
        input.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "a", code: "KeyA", bubbles: true, composed: true }));
        input.dispatchEvent(new KeyboardEvent("keyup", { key: "a", code: "KeyA", bubbles: true, composed: true }));
        if (debug) console.log("[CDP fillAndSubmit] 📝 Step 5: Framework events (input, change, keyup) dispatched. Value length:", safeText.length, "chars.");

        const preSubmitVal = input.value || input.textContent || "";
        if (debug) console.log("[CDP fillAndSubmit] 🔍 Pre-submit DOM input verification | Length:", preSubmitVal.length, "Chars | Preview:", JSON.stringify(preSubmitVal.slice(0, 100)));

        if (debug) console.log("[CDP fillAndSubmit] ⏳ Step 6: Polling submit button with selector:", ${JSON.stringify(opts.submitSelector)});
        const submitBtn = await waitForElement(${JSON.stringify(opts.submitSelector)}, 2500);
        if (submitBtn) {
          if (debug) console.log("[CDP fillAndSubmit] 🚀 Step 7: Submit button found & clicked:", submitBtn.tagName, { ariaLabel: submitBtn.getAttribute('aria-label'), xid: submitBtn.getAttribute('data-xid') });
          submitBtn.removeAttribute("disabled");
          submitBtn.removeAttribute("aria-disabled");
          submitBtn.classList.remove("Z3UdVc", "IbS5tc", "wdK4Nc");
          submitBtn.click();
        } else {
          if (debug) console.log("[CDP fillAndSubmit] ⌨️ Step 7: Submit button not found within 2.5s. Dispatching Enter KeyboardEvent.");
          input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));
        }

        if (debug) console.log("[CDP fillAndSubmit] 🏁 Step 8: Execution complete! Value verified in target element:", { valueLength: input.value?.length || input.textContent?.length || 0 });
        return true;

        } finally {
          window.__cdp_sending = false;
        }
      })()`;
      return evaluate(ws, expr);
    }
  };
}

export type CDPClient = ReturnType<typeof create>;

// Hanya jalankan CLI logic jika file ini dipanggil langsung dari terminal
if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    console.log("Usage: cdp --page-url <url> [--server <host:port>] [--keep] [--screenshot]");
    console.log("  --page-url         URL tujuan navigasi (required)");
    console.log("  --server           Host dan port CDP Chrome (default: 127.0.0.1:9210)");
    console.log("  --keep, -k         Jaga tab tetap terbuka setelah navigasi");
    console.log("  --screenshot, -s   Simpan screenshot halaman sebagai PNG");
    console.log("");
    console.log("Example: cdp --page-url http://192.168.100.36:5173 --server 127.0.0.1:9210 --keep");
    console.log("         cdp --page-url http://192.168.100.36:5174 --screenshot");
    process.exit(0);
  }

  // Arg parser helper
  function getFlag(flag: string): string | undefined {
    const idx = args.indexOf(flag);
    return idx !== -1 && args[idx + 1] ? args[idx + 1] : undefined;
  }

  const keepOpen = args.includes("--keep") || args.includes("-k");
  const hasScreenshot = args.includes("--screenshot") || args.includes("-s");

  // Named flags only
  const url = getFlag("--page-url");
  let server = getFlag("--server") ?? "127.0.0.1:9210";

  // If server is just digits (port), convert to 127.0.0.1:port
  if (/^\d+$/.test(server)) {
    server = `127.0.0.1:${server}`;
  }

  if (!url) {
    console.error("Error: --page-url is required.");
    process.exit(1);
  }

  async function run() {
    console.log(`Connecting to Chrome on server ${server} over CDP WebSocket...`);
    let browser;
    try {
      // 1. Tembak ws: dapatkan URL websocket debugger dari /json/version
      const versionRes = await fetch(`http://${server}/json/version`);
      if (!versionRes.ok) {
        throw new Error(`Failed to fetch version from Chrome: ${versionRes.statusText}`);
      }
      const versionData: any = await versionRes.json();
      const wsUrl = versionData.webSocketDebuggerUrl;
      if (!wsUrl) {
        throw new Error("webSocketDebuggerUrl not found in /json/version");
      }
      console.log(`Found WebSocket debugger URL: ${wsUrl}`);

      // 2. Connect langsung ke WebSocket endpoint
      browser = await puppeteer.connect({
        browserWSEndpoint: wsUrl,
        defaultViewport: null
      });
      console.log("Connected successfully! Opening a new tab...");
      const page = await browser.newPage();

      // Bypass SSL errors
      const pageClient = await page.target().createCDPSession();
      await pageClient.send("Security.setIgnoreCertificateErrors", { ignore: true });

      // Setup console error listener
      page.on("console", (msg) => {
        console.log(`[Browser Console ${msg.type().toUpperCase()}] ${msg.text()}`);
      });
      page.on("pageerror", (err) => {
        console.log(`[Browser Page Error] ${err.message}\n${err.stack}`);
      });
      page.on("requestfailed", (req) => {
        console.log(`[Network Error] Failed: ${req.url()} - ${req.failure()?.errorText || "Unknown Error"}`);
      });

      console.log(`Navigating to ${url} ...`);
      try {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 8000 });
      } catch (gotoError: any) {
        console.log("Navigation warning (ignored):", gotoError.message);
      }

      console.log("Waiting 5 seconds for rendering...");
      await new Promise(resolve => setTimeout(resolve, 5000));

      const currentUrl = page.url();
      console.log("Current Page URL:", currentUrl);

      const title = await page.title();
      console.log("Page Title:", title);

      if (hasScreenshot) {
        const filename = `screenshot_${Date.now()}.png`;
        await page.screenshot({ path: filename });
        console.log(`Screenshot saved to: ${filename}`);
      } else {
        const bodyHtml = await page.evaluate(() => document.body.innerHTML || "EMPTY_BODY");
        console.log("Body HTML content:", bodyHtml);
      }

      if (!keepOpen || hasScreenshot) {
        console.log("Closing the tab...");
        await page.close();
        console.log("Tab closed successfully!");
      } else {
        console.log("Keeping the tab open as requested.");
      }
    } catch (e: any) {
      console.error("CDP execution failed:", e.stack || e.message);
      process.exit(1);
    } finally {
      if (browser) {
        browser.disconnect();
      }
    }
  }

  run();
}