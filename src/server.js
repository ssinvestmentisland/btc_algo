import "dotenv/config";
import express from "express";
import { fileURLToPath } from "node:url";
import { DeltaTicker } from "./delta-ticker.js";

export function createApp({ symbol, state }) {
  const app = express();
  const subscribers = new Set();

  app.locals.publishSse = (event, data) => {
    const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const response of subscribers) {
      if (!response.write(message)) {
        subscribers.delete(response);
        response.end();
      }
    }
  };

  app.get("/health", (_request, response) => {
    response.json({
      status: state.connected ? "ok" : "connecting",
      symbol,
      tickerConnected: state.connected,
    });
  });

  app.get("/api/ltp", (_request, response) => {
    if (!state.latest) {
      return response.status(503).json({
        symbol,
        ltp: null,
        receivedAt: null,
        tickerConnected: state.connected,
      });
    }

    return response.json({
      ...state.latest,
      receivedAt: state.latest.receivedAt,
      tickerConnected: state.connected,
    });
  });

  app.get(["/events", "/api/events"], (request, response) => {
    response.set({
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "Content-Type": "text/event-stream",
      "X-Accel-Buffering": "no",
    });
    response.flushHeaders();
    response.write("retry: 3000\n\n");

    subscribers.add(response);
    response.write(
      `event: status\ndata: ${JSON.stringify({
        symbol,
        tickerConnected: state.connected,
      })}\n\n`,
    );
    if (state.latest) {
      response.write(`event: price\ndata: ${JSON.stringify(state.latest)}\n\n`);
    }

    const heartbeat = setInterval(() => response.write(": keepalive\n\n"), 25_000);
    request.on("close", () => {
      clearInterval(heartbeat);
      subscribers.delete(response);
    });
  });

  app.use(express.static(fileURLToPath(new URL("../public/", import.meta.url))));
  return app;
}

export function startServer() {
  const symbol = (process.env.DELTA_SYMBOL || "BTCUSD").trim().toUpperCase();
  if (!symbol) throw new Error("DELTA_SYMBOL must not be empty");

  const state = { connected: false, latest: null };
  const app = createApp({ symbol, state });
  const port = Number(process.env.PORT || 3000);
  const server = app.listen(port, () => {
    console.log(`BTC Algo API listening on http://localhost:${port}`);
  });

  const ticker = new DeltaTicker({
    symbol,
    onPrice: (price) => {
      state.latest = { ...price, receivedAt: new Date().toISOString() };
      app.locals.publishSse("price", state.latest);
    },
    onConnectionChange: (connected) => {
      state.connected = connected;
      console.log(`Delta trade feed ${connected ? "connected" : "disconnected"}`);
      app.locals.publishSse("status", { symbol, tickerConnected: connected });
    },
    onError: (error) => console.error("Delta trade feed error:", error.message),
  });
  ticker.start();

  const shutdown = () => {
    ticker.stop();
    server.close(() => process.exit(0));
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  return { server, ticker };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startServer();
}
