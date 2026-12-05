# BTC Algo

Node.js + Express starter that reads BTC's last-traded price (LTP) from Delta
Exchange's public WebSocket feed and serves it over HTTP. It is read-only and
does not place orders.

The default Delta India symbol is `BTCUSD` (perpetual futures). To use the BTC
spot market, set `DELTA_SYMBOL=BTC_INR`.

## Setup

```bash
npm install
cp .env.example .env
npm start
```

The server connects to Delta's public `trades` channel, which streams each
execution instead of the `ticker` channel's five-second updates. It listens on
port 3000 by default; change `PORT` in `.env` to use another port.

Open `http://localhost:3000` to view the live price dashboard. The page uses
Server-Sent Events (SSE) to receive price and connection updates without
polling.

## API

- `GET /` serves the live dashboard.
- `GET /api/ltp` returns the latest ticker, including `symbol`, `ltp`,
  `exchangeTimestamp`, and local `receivedAt`.
- `GET /events` streams `status` and `price` events over SSE.
- `GET /health` reports whether the ticker WebSocket is connected.

For example:

```bash
curl http://localhost:3000/api/ltp
```

`/api/ltp` responds with HTTP 503 until the first ticker update arrives.

`DELTA_EXCHANGE_API_KEY` and `DELTA_EXCHANGE_API_SECRET` are included in
`.env.example` for future private API features. The public market-data feed does
not require or use credentials. Keep real keys in `.env`; never commit them.

## Tests

```bash
npm test
```
