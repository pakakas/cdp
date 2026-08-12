/**
 * Helper untuk eksekusi CDP Runtime.evaluate via WebSocket
 */
export default function evaluate(ws: WebSocket, expression: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const reqId = Math.floor(Math.random() * 100000);
    const handler = (msg: MessageEvent) => {
      try {
        const data = JSON.parse(msg.data);
        if (data.id === reqId) {
          ws.removeEventListener('message', handler);
          resolve(data.result?.result?.value);
        }
      } catch (e) {
        reject(e);
      }
    };

    ws.addEventListener('message', handler);
    ws.send(JSON.stringify({
      id: reqId,
      method: 'Runtime.evaluate',
      params: {
        expression,
        returnByValue: true,
        awaitPromise: true,
      }
    }));
  });
}
