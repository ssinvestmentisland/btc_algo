import WebSocket from "ws";

export const DELTA_PUBLIC_WS_URL = "wss://public-socket.india.delta.exchange";
export const TRADES_CHANNEL = "trades";

export function createSubscription(symbol) {
  return {
    type: "subscribe",
    payload: {
      channels: [{ name: TRADES_CHANNEL, symbols: [symbol] }],
    },
  };
}

function normalizePrice(value) {
  const rawPrice = String(value).trim();
  const numericPrice = Number(rawPrice);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
    throw new Error(`Invalid trade price: ${rawPrice}`);
  }

  const [mantissa, exponentText] = rawPrice.toLowerCase().split("e");
  if (exponentText === undefined) return rawPrice;

  const exponent = Number(exponentText);
  const unsignedMantissa = mantissa.replace(/^\+/, "");
  const [whole, fraction = ""] = unsignedMantissa.split(".");
  const digits = `${whole}${fraction}`;
  if (!Number.isInteger(exponent) || !/^\d+$/.test(digits)) {
    throw new Error(`Invalid trade price: ${rawPrice}`);
  }

  const decimalPosition = whole.length + exponent;
  if (decimalPosition <= 0) {
    return `0.${"0".repeat(-decimalPosition)}${digits}`;
  }
  if (decimalPosition >= digits.length) {
    const integer = digits.replace(/^0+(?=\d)/, "");
    return `${integer}${"0".repeat(decimalPosition - digits.length)}`;
  }

  const integer = digits.slice(0, decimalPosition).replace(/^0+(?=\d)/, "");
  const decimal = digits.slice(decimalPosition);
  return `${integer}.${decimal}`;
}

export function parseTrade(message, symbol) {
  const trade = JSON.parse(message.toString());
  if (trade?.type !== TRADES_CHANNEL || trade.sy !== symbol || trade.p == null) {
    return null;
  }

  return {
    symbol,
    ltp: normalizePrice(trade.p),
    exchangeTimestamp: trade.t ?? trade.ts ?? null,
  };
}

export function isOutOfOrderTrade(price, latestExchangeTimestamp) {
  if (latestExchangeTimestamp === null || price.exchangeTimestamp == null) return false;
  const timestamp = Number(price.exchangeTimestamp);
  return Number.isFinite(timestamp) && timestamp < latestExchangeTimestamp;
}

export class DeltaTicker {
  constructor({ symbol, onPrice, onConnectionChange, onError = console.error }) {
    this.symbol = symbol;
    this.onPrice = onPrice;
    this.onConnectionChange = onConnectionChange;
    this.onError = onError;
    this.socket = null;
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.reconnectDelay = 1000;
    this.latestExchangeTimestamp = null;
    this.stopped = true;
  }

  start() {
    if (!this.stopped) return;
    this.stopped = false;
    this.connect();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    clearInterval(this.pingTimer);
    this.socket?.close();
    this.onConnectionChange(false);
  }

  connect() {
    if (this.stopped) return;
    const socket = new WebSocket(DELTA_PUBLIC_WS_URL);
    this.socket = socket;

    socket.on("open", () => {
      this.reconnectDelay = 1000;
      this.onConnectionChange(true);
      socket.send(JSON.stringify(createSubscription(this.symbol)));
      this.pingTimer = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) socket.ping();
      }, 20_000);
    });

    socket.on("message", (message) => {
      try {
        const event = JSON.parse(message.toString());
        if (event.type === "subscriptions") {
          for (const channel of event.channels ?? []) {
            if (channel.error) this.onError(new Error(channel.error));
          }
        }
        const price = parseTrade(message, this.symbol);
        if (price) {
          if (isOutOfOrderTrade(price, this.latestExchangeTimestamp)) return;
          const timestamp = price.exchangeTimestamp == null
            ? Number.NaN
            : Number(price.exchangeTimestamp);
          if (Number.isFinite(timestamp)) this.latestExchangeTimestamp = timestamp;
          this.onPrice(price);
        }
      } catch (error) {
        this.onError(error);
      }
    });

    socket.on("error", (error) => this.onError(error));

    socket.on("close", () => {
      clearInterval(this.pingTimer);
      this.onConnectionChange(false);
      if (this.stopped) return;

      this.reconnectTimer = setTimeout(() => this.connect(), this.reconnectDelay);
      this.reconnectDelay = Math.min(this.reconnectDelay * 2, 30_000);
    });
  }
}
