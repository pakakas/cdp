export async function cdpSend(cdp: any, method: string, params: any) {
  if (typeof cdp?.send === "function") return cdp.send(method, params);
  if (typeof cdp?.sendJson === "function") return cdp.sendJson({ method, params });
  if (cdp?.ws && typeof cdp.ws.send === "function") {
    return cdp.ws.send(JSON.stringify({ id: Math.floor(Math.random() * 100000), method, params }));
  }
}

export async function cdpEvaluate(cdp: any, expression: string) {
  if (!cdp) return null;
  if (typeof cdp.evaluate === "function") return cdp.evaluate(expression);
  if (typeof cdp.send === "function") {
    const res = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (res?.result?.result !== undefined) return res.result.result.value;
    if (res?.result?.value !== undefined) return res.result.value;
    if (res?.value !== undefined) return res.value;
    return res;
  }
  return null;
}

export default function evaluate(ws: WebSocket, expression: string): Promise<any> {
  return cdpEvaluate({ ws }, expression);
}
