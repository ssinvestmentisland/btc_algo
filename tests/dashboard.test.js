import assert from "node:assert/strict";
import test from "node:test";
import { formatTabTitle } from "../public/app.js";

test("formats the browser title with the live price and direction", () => {
  assert.equal(formatTabTitle("BTCUSD", "44501.0", "up"), "▲ 44501.0 USD | BTC Algo");
  assert.equal(formatTabTitle("BTCUSD", "44499.5", "down"), "▼ 44499.5 USD | BTC Algo");
  assert.equal(formatTabTitle("BTC_INR", "3710000", null), "3710000 INR | BTC Algo");
});
