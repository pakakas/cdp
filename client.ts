/**
 * Klien CDP berbasis WebSocket yang dipakai bersama oleh adapter mt-infer-adapters.
 * Menyediakan `send`, `evaluate`, `onEvent`, dan `close`.
 */

export function createClient(ws: WebSocket) {
  let nextId = 1;
  const callbacks = new Map<number, (res: any) => void>();
  const listeners = new Map<string, Set<(params: any) => void>>();

  ws.onmessage = (evt) => {
    const msg = JSON.parse(evt.data.toString());
    if (msg.method && !msg.id) {
      for (const cb of listeners.get(msg.method) || []) cb(msg.params || {});
    }
    if (msg.id && callbacks.has(msg.id)) {
      const cb = callbacks.get(msg.id)!;
      callbacks.delete(msg.id);
      cb(msg);
    }
  };

  return {
    ws,
    send: (method: string, params: any = {}) =>
      new Promise<any>((res) => {
        const id = nextId++;
        callbacks.set(id, res);
        ws.send(JSON.stringify({ id, method, params }));
      }),
    evaluate: (expression: string) =>
      new Promise<any>((res) => {
        const id = nextId++;
        callbacks.set(id, (msg) =>
          res(msg.error ? null : (msg.result?.result?.value ?? msg.result?.value ?? msg.value))
        );
        ws.send(
          JSON.stringify({
            id,
            method: "Runtime.evaluate",
            params: { expression, returnByValue: true, awaitPromise: true },
          })
        );
      }),
    onEvent: (method: string, cb: (params: any) => void) => {
      if (!listeners.has(method)) listeners.set(method, new Set());
      listeners.get(method)!.add(cb);
      return () => listeners.get(method)?.delete(cb);
    },
    close: () => {
      try { ws.close(); } catch {}
    },
  };
}

export type CDPClient = ReturnType<typeof createClient>;

/**
 * Buka koneksi WebSocket ke CDP, bangun klien, lalu aktifkan domain yang diminta.
 */
export async function connect(wsUrl: string, domains: string[] = []): Promise<CDPClient> {
  const ws = new WebSocket(wsUrl);
  await new Promise<void>((resolve, reject) => {
    ws.onopen = () => resolve();
    ws.onerror = (err) => reject(err);
  });

  const client = createClient(ws);

  // Fokus emulation: bikin renderer menganggap dirinya fokus walau window-nya
  // TIDAK diangkat/aktif di OS. Ini yang bikin Input.insertText / dispatchKeyEvent
  // tetap terkirim ke elemen aktif tanpa perlu mengklik mouse fisik (yang justru
  // mengangkat window Brave ke depan).
  await client.send("Emulation.setFocusEmulationEnabled", { enabled: true }).catch(() => {});

  for (const domain of domains) await client.send(`${domain}.enable`).catch(() => {});
  return client;
}
