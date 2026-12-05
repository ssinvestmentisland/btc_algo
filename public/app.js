export function formatTabTitle(symbol, ltp, direction = null) {
  const arrow = direction === "up" ? "▲ " : direction === "down" ? "▼ " : "";
  const quoteCurrency = symbol.endsWith("_INR") ? "INR" : "USD";
  return `${arrow}${ltp} ${quoteCurrency} | BTC Algo`;
}

if (typeof document !== "undefined") {
  const connection = document.querySelector("#connection");
  const connectionLabel = document.querySelector("#connection-label");
  const priceElement = document.querySelector("#price");
  const symbolElement = document.querySelector("#symbol");
  const updatedAtElement = document.querySelector("#updated-at");
  const events = new EventSource("/api/events");
  let tickerConnected = false;
  let previousPrice = null;
  let direction = null;

  function renderConnection() {
    const live = events.readyState === EventSource.OPEN && tickerConnected;
    connection.classList.toggle("live", live);
    connectionLabel.textContent = live
      ? "Live · Delta connected"
      : events.readyState === EventSource.CONNECTING
        ? "Reconnecting"
        : tickerConnected
          ? "Connecting to stream"
          : "Waiting for Delta";
  }

  events.addEventListener("status", (event) => {
    const status = JSON.parse(event.data);
    tickerConnected = status.tickerConnected;
    if (status.symbol) symbolElement.textContent = status.symbol;
    renderConnection();
  });

  events.addEventListener("price", (event) => {
    const tick = JSON.parse(event.data);
    const numericPrice = Number(tick.ltp);
    if (previousPrice !== null && Number.isFinite(numericPrice)) {
      if (numericPrice > previousPrice) direction = "up";
      else if (numericPrice < previousPrice) direction = "down";
    }

    symbolElement.textContent = tick.symbol;
    priceElement.textContent = String(tick.ltp).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    document.title = formatTabTitle(tick.symbol, tick.ltp, direction);
    updatedAtElement.textContent = tick.receivedAt
      ? new Date(tick.receivedAt).toLocaleTimeString()
      : "—";

    if (Number.isFinite(numericPrice)) previousPrice = numericPrice;
  });

  events.onopen = renderConnection;
  events.onerror = renderConnection;
}
