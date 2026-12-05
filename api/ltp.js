export default async function handler(request, response) {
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

  try {
    const upstream = await fetch(
      `https://api.india.delta.exchange/v2/tickers/${encodeURIComponent(symbol)}`,
      { signal: AbortSignal.timeout(5_000) },
    );
    if (!upstream.ok) {
      console.error(`Delta ticker REST request failed with HTTP ${upstream.status}`);
      response.status(502).json({ error: "Delta Exchange ticker request failed" });
      return;
    }

    const payload = await upstream.json();
    const ticker = payload?.result;
    if (payload?.success !== true || ticker?.close == null) {
      console.error("Delta ticker REST response did not contain a ticker price");
      response.status(502).json({ error: "Delta Exchange returned no ticker price" });
      return;
    }

    response.status(200).json({
      symbol: ticker.symbol || symbol,
      ltp: String(ticker.close),
      exchangeTimestamp: ticker.timestamp ?? null,
      receivedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Delta ticker REST request failed:", error);
    response.status(502).json({ error: "Unable to retrieve ticker from Delta Exchange" });
  }
}
