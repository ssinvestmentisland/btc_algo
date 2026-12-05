import { DeltaTicker } from "../src/delta-ticker.js";

export const config = {
  maxDuration: 60,
};

export default function handler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    response.status(405).json({ error: "Method not allowed" });
    return;
  }

  const symbol = (process.env.DELTA_SYMBOL || "BTCUSD").trim().toUpperCase();
  if (!symbol) {
    response.status(500).json({ error: "DELTA_SYMBOL must not be empty" });
    return;
  }

  response.setHeader("Cache-Control", "no-cache, no-transform");
  response.setHeader("Connection", "keep-alive");
  response.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  response.setHeader("X-Accel-Buffering", "no");
  response.flushHeaders();
  response.write("retry: 3000\n\n");

  let closed = false;
  let heartbeat;
  let ticker;

  const closeStream = () => {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    ticker?.stop();
  };

  const sendEvent = (event, data) => {
    if (closed) return;
    if (!response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)) {
      response.end();
      closeStream();
    }
  };

  response.on("close", closeStream);
  sendEvent("status", { symbol, tickerConnected: false });
  heartbeat = setInterval(() => response.write(": keepalive\n\n"), 15_000);

  ticker = new DeltaTicker({
    symbol,
    onPrice: (price) => {
      sendEvent("price", { ...price, receivedAt: new Date().toISOString() });
    },
    onConnectionChange: (connected) => {
      sendEvent("status", { symbol, tickerConnected: connected });
    },
    onError: (error) => console.error("Delta trade feed error:", error.message),
  });
  ticker.start();
}
