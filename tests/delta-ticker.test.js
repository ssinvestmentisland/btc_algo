import assert from "node:assert/strict";
import test from "node:test";
import {
  createSubscription,
  isOutOfOrderTrade,
  parseTrade,
  TRADES_CHANNEL,
} from "../src/delta-ticker.js";

test("builds a Delta trades subscription for the requested symbol", () => {
  assert.deepEqual(createSubscription("BTCUSD"), {
    type: "subscribe",
    payload: {
      channels: [{ name: TRADES_CHANNEL, symbols: ["BTCUSD"] }],
    },
  });
});

test("parses the executed trade price and exchange timestamp", () => {
  assert.deepEqual(
    parseTrade(
      Buffer.from('{"type":"trades","sy":"BTCUSD","p":"67321.50","t":123,"ts":456}'),
      "BTCUSD",
    ),
    { symbol: "BTCUSD", ltp: "67321.50", exchangeTimestamp: 123 },
  );
});

test("normalizes prices encoded in scientific notation", () => {
  assert.equal(
    parseTrade(Buffer.from('{"type":"trades","sy":"BTCUSD","p":"4.46e4"}'), "BTCUSD").ltp,
    "44600",
  );
  assert.equal(
    parseTrade(Buffer.from('{"type":"trades","sy":"BTCUSD","p":"4.46e-2"}'), "BTCUSD").ltp,
    "0.0446",
  );
  assert.equal(
    parseTrade(Buffer.from('{"type":"trades","sy":"BTCUSD","p":"0.5e1"}'), "BTCUSD").ltp,
    "5",
  );
});

test("ignores subscription acknowledgements and other symbols", () => {
  assert.equal(parseTrade(Buffer.from('{"type":"subscriptions"}'), "BTCUSD"), null);
  assert.equal(parseTrade(Buffer.from('{"type":"trades","sy":"ETHUSD","p":"100"}'), "BTCUSD"), null);
});

test("rejects a non-positive trade price", () => {
  assert.throws(() => parseTrade(Buffer.from('{"type":"trades","sy":"BTCUSD","p":"0"}'), "BTCUSD"));
});

test("ignores trades that arrive behind the latest exchange timestamp", () => {
  assert.equal(isOutOfOrderTrade({ exchangeTimestamp: 99 }, 100), true);
  assert.equal(isOutOfOrderTrade({ exchangeTimestamp: 101 }, 100), false);
  assert.equal(isOutOfOrderTrade({ exchangeTimestamp: null }, 100), false);
});
