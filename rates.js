// Live exchange rates for server.js.
// Rates come from Frankfurter (central banks and other official sources). If it is down, ExchangeRate-API
// is used instead. If both are down, the last good rates are used, and finally the fixed sample rates.
// Nothing about our visitors is ever sent to these services.

const { destinations } = require("./public/budgetMath");

const keepFor = 6 * 60 * 60 * 1000;      // ask again after 6 hours (the services update about once a day)
const retryAfter = 10 * 60 * 1000;       // after a failure, wait 10 minutes before trying again
const timeout = 5000;                    // give up on a slow service after 5 seconds
const maxSize = 200000;                  // refuse answers bigger than about 200 KB
const maxAge = 7 * 24 * 60 * 60 * 1000;  // rates older than a week are not "today's rates"

// The currencies our destinations use, for example ["JPY", "KRW", "EUR"]. Dollars need no rate.
const codes = [...new Set(Object.values(destinations).map(place => place.currency))].filter(code => code !== "USD");

// The fixed rates from budgetMath.js, used for the safety check and as the last resort
const sampleRates = Object.fromEntries(Object.values(destinations).filter(place => place.currency !== "USD").map(place => [place.currency, place.perDollar]));

let latest = null;        // the newest good rates
let nextTry = 0;          // when we may ask again
let running = null;       // a request already on its way, so many visitors share one

// Gets JSON from a service, and fails if it is slow or answers with an error
async function getJson(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeout),
    redirect: "error",      // never follow the service to somewhere else
    headers: { Accept: "application/json" }
  });
  if (!response.ok) {
    throw new Error("The service answered " + response.status);
  }

  // Read piece by piece, so a huge answer is stopped early
  const pieces = [];
  let size = 0;
  for await (const piece of response.body) {
    size += piece.length;
    if (size > maxSize) {
      throw new Error("The answer is too big");
    }
    pieces.push(piece);
  }
  return JSON.parse(Buffer.concat(pieces).toString("utf8"));
}

// Never trust numbers from outside without checking: every currency must be there, and each rate must be
// within half to double of the sample rate, so one bad answer cannot show nonsense prices
function checkRates(rates) {
  const checked = {};
  for (const code of codes) {
    const rate = rates[code];
    if (typeof rate !== "number" || !(rate > sampleRates[code] / 2 && rate < sampleRates[code] * 2)) {
      throw new Error("The rate for " + code + " looks wrong");
    }
    checked[code] = rate;
  }
  return checked;
}

// How old a date is, in milliseconds
function age(date) {
  return Date.now() - Date.parse(date + "T00:00:00Z");
}

// Must be a real date like "2026-12-01" from the last week (time zones can put it one day ahead)
function checkDate(text) {
  const isDate = /^\d{4}-\d{2}-\d{2}$/.test(String(text));
  if (!isDate || !(age(text) <= maxAge && age(text) >= -2 * 24 * 60 * 60 * 1000)) {
    throw new Error("The date looks wrong or too old");
  }
  return text;
}

// First choice: Frankfurter
async function fromFrankfurter() {
  const rows = await getJson("https://api.frankfurter.dev/v2/rates?base=USD&quotes=" + codes.join(","));
  const rates = checkRates(Object.fromEntries(rows.map(row => [row.quote, row.rate])));
  const dates = rows.map(row => checkDate(row.date)).sort();
  // Currencies can have different dates, so show the oldest one
  return { live: true, label: "Rates from ", source: "Frankfurter", sourceUrl: "https://frankfurter.dev", date: dates[0], rates };
}

// Second choice: ExchangeRate-API (its free service asks for a visible link, which the page shows)
async function fromExchangeRateApi() {
  const answer = await getJson("https://open.er-api.com/v6/latest/USD");
  const rates = checkRates(answer.rates);
  const date = checkDate(new Date(answer.time_last_update_unix * 1000).toISOString().slice(0, 10));
  return { live: true, label: "", source: "Rates By Exchange Rate API", sourceUrl: "https://www.exchangerate-api.com", date, rates };
}

// Tries each service in order and remembers the first good answer
async function refresh() {
  for (const service of [fromFrankfurter, fromExchangeRateApi]) {
    try {
      latest = await service();
      nextTry = Date.now() + keepFor;
      return;
    } catch (err) {
      console.log("Exchange rates (" + service.name + "): " + JSON.stringify(String(err.message).slice(0, 200)));
    }
  }
  nextTry = Date.now() + retryAfter;
}

// The rates to show right now. It never fails, because it can always fall back to the sample rates.
async function getRates() {
  if (Date.now() >= nextTry) {
    running = running || refresh().finally(() => { running = null; });
    if (!latest) {
      await running;   // nothing to show yet, so wait. Otherwise it updates in the background.
    }
  }
  if (latest && age(latest.date) <= maxAge) {
    return latest;
  }
  return { live: false, label: "", source: "Sample rates", sourceUrl: "", date: "", rates: sampleRates };
}

module.exports = { getRates };
