// Loaded into the test server before server.js. It lets the tests move the clock, and answers for the
// exchange rate services so the tests never use the internet.

const fs = require("fs");
const path = require("path");

const folder = process.env.TEST_FOLDER;
const read = name => fs.readFileSync(path.join(folder, name), "utf8");

// The clock: clock.txt holds how many milliseconds to add
const realNow = Date.now;
Date.now = () => realNow() + Number(read("clock.txt"));

// The exchange rate services: rates.txt says how they should behave. Dates are always recent.
const good = { JPY: 159.64, KRW: 1330.74, EUR: 0.91519, DOP: 60.969, MAD: 10.061, ZAR: 17.379,
  VND: 25887, PEN: 3.4715, MXN: 19.6426, THB: 33.873, CZK: 22.357, AUD: 1.5083, GBP: 0.76514,
  AED: 3.6725, BAM: 1.7931, BRL: 5.5626, CAD: 1.4266, CHF: 0.84066, CNY: 6.6504, COP: 3507.53, CRC: 442.69, DKK: 6.854, GTQ: 7.6442, HUF: 338.71, IDR: 18356, INR: 92.26, ISK: 125.78, JMD: 157.17, JOD: 0.709, KHR: 4077.95, MYR: 4.1269, NOK: 9.8126, NPR: 147.63, NZD: 1.8374, PHP: 63.739, PLN: 4.0912, SEK: 10.279, TWD: 32.908, TZS: 2672.68, UYU: 40.728 };
const day = daysAgo => new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
let asked = 0;
global.fetch = async url => {
  asked += 1;
  fs.writeFileSync(path.join(folder, "asked.txt"), String(asked));
  const mode = read("rates.txt").trim();
  const isFirst = url.includes("frankfurter");
  const json = data => new Response(JSON.stringify(data));
  const rows = (older, newer) => Object.keys(good).map(quote => ({ date: quote === "DOP" ? older : newer, quote, rate: good[quote] }));

  if (mode === "down" || (mode === "backup" && isFirst)) {
    throw new Error("no connection\nfake log line");
  }
  if (mode === "nonsense") {
    return json(isFirst ? rows(day(1), day(0)).map(row => row.quote === "JPY" ? { ...row, rate: 999999 } : row) : { rates: { JPY: "<script>" } });
  }
  if (mode === "old") {
    return json(isFirst ? rows(day(30), day(30)) : { time_last_update_unix: Date.now() / 1000 - 30 * 24 * 60 * 60, rates: good });
  }
  if (mode === "baddate") {
    return json(isFirst ? rows("2026-99-99", "2026-99-99") : { time_last_update_unix: "x", rates: good });
  }
  if (mode === "huge") {
    return new Response(" ".repeat(5000000) + "[]");
  }
  return json(isFirst ? rows(day(1), day(0)) : { time_last_update_unix: Date.now() / 1000, rates: { ...good, JPY: 160 } });
};
