import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../src/server.js";

async function withServer(app, run) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();

  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

test("serves the latest ticker price from the LTP endpoint", async () => {
  const state = {
    connected: true,
    latest: {
      symbol: "BTCUSD",
      ltp: "67321.50",
      exchangeTimestamp: 123,
      receivedAt: "2026-01-01T00:00:00.000Z",
    },
  };

  await withServer(createApp({ symbol: "BTCUSD", state }), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/ltp`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      ...state.latest,
      tickerConnected: true,
    });
  });
});

test("returns 503 until the first ticker update arrives", async () => {
  const state = { connected: false, latest: null };

  await withServer(createApp({ symbol: "BTCUSD", state }), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/ltp`);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      symbol: "BTCUSD",
      ltp: null,
      receivedAt: null,
      tickerConnected: false,
    });
  });
});

test("serves the live price dashboard", async () => {
  await withServer(
    createApp({ symbol: "BTCUSD", state: { connected: false, latest: null } }),
    async (baseUrl) => {
      const response = await fetch(baseUrl);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /text\/html/);
      const html = await response.text();
      assert.match(html, /Bitcoin price/);
      assert.match(html, /src="\/app\.js"/);

      const scriptResponse = await fetch(`${baseUrl}/app.js`);
      assert.equal(scriptResponse.status, 200);
      assert.match(await scriptResponse.text(), /document\.title = formatTabTitle/);
    },
  );
});

test("streams current status and price to SSE clients", async () => {
  const state = {
    connected: true,
    latest: {
      symbol: "BTCUSD",
      ltp: "67321.5",
      exchangeTimestamp: 123,
      receivedAt: "2026-01-01T00:00:00.000Z",
    },
  };

  await withServer(createApp({ symbol: "BTCUSD", state }), async (baseUrl) => {
    const controller = new AbortController();
    try {
      const response = await fetch(`${baseUrl}/api/events`, { signal: controller.signal });
      assert.match(response.headers.get("content-type"), /^text\/event-stream/);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let stream = "";
      while (!stream.includes("event: price")) {
        const { value, done } = await reader.read();
        assert.equal(done, false);
        stream += decoder.decode(value);
      }

      assert.match(stream, /event: status\ndata: .*"tickerConnected":true/);
      assert.match(stream, /event: price\ndata: .*"ltp":"67321\.5"/);
      await reader.cancel();
    } finally {
      controller.abort();
    }
  });
});
