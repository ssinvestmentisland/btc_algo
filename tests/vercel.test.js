import assert from "node:assert/strict";
import test from "node:test";
import eventsHandler from "../api/events.js";
import handler from "../api/ltp.js";

function createResponse() {
  return {
    headers: {},
    statusCode: null,
    body: null,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("Vercel SSE function rejects non-GET requests", () => {
  const response = createResponse();
  eventsHandler({ method: "POST" }, response);
  assert.equal(response.statusCode, 405);
  assert.equal(response.headers.Allow, "GET");
});

test("Vercel LTP function returns Delta's last-trade ticker data", async () => {
  const originalFetch = globalThis.fetch;
  const originalSymbol = process.env.DELTA_SYMBOL;
  process.env.DELTA_SYMBOL = "BTCUSD";
  globalThis.fetch = async (url) => {
    assert.equal(url, "https://api.india.delta.exchange/v2/tickers/BTCUSD");
    return {
      ok: true,
      json: async () => ({
        success: true,
        result: { symbol: "BTCUSD", close: "67321.5", timestamp: 123 },
      }),
    };
  };

  try {
    const response = createResponse();
    await handler({ method: "GET" }, response);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(
      { ...response.body, receivedAt: undefined },
      {
        symbol: "BTCUSD",
        ltp: "67321.5",
        exchangeTimestamp: 123,
        receivedAt: undefined,
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalSymbol === undefined) delete process.env.DELTA_SYMBOL;
    else process.env.DELTA_SYMBOL = originalSymbol;
  }
});
