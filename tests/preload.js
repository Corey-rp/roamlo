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
const good = { JPY: 159.64, KRW: 1330.74, EUR: 0.91519, DOP: 60.969 };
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
