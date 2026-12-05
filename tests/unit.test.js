// Quick checks of the password rules and the budget math. Run with: npm test

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const math = require("../public/budgetMath");
const { climate } = require("../public/climate");
const { passwordProblem } = require("../passwordRules");

test("every place has the expected daily totals", () => {
  // place: [standard local, standard dollars, saver local, saver dollars], from docs/new-places.md
  const expected = {
    tokyo: [30990, 194, 11513, 73],
    seoul: [170000, 128, 65020, 49],
    amsterdam: [214, 230, 85, 92],
    santodomingo: [6311, 103, 2582, 42],
    marrakech: [886, 88, 342, 34],
    capetown: [2991, 172, 1581, 91],
    hanoi: [1475000, 56, 543500, 22],
    lima: [310, 90, 107, 31],
    mexicocity: [3948, 201, 1394, 70],
    bangkok: [3385, 100, 1287, 39],
    prague: [3042, 136, 1252, 56],
    sydney: [307, 203, 112, 74],
    london: [220, 288, 82, 107],
    lisbon: [176, 190, 76, 82],
    barcelona: [194, 208, 74, 81],
    paris: [277, 298, 103, 112],
    rome: [216, 233, 83, 89],
    berlin: [184, 198, 69, 75],
    vienna: [185, 199, 69, 74],
    athens: [161, 173, 65, 71],
    budapest: [36930, 109, 13900, 41],
    krakow: [319, 79, 126, 30],
    copenhagen: [1816, 265, 733, 107],
    stockholm: [2209, 215, 904, 87],
    oslo: [1413, 144, 637, 66],
    reykjavik: [35990, 286, 14090, 111],
    zurich: [286, 340, 124, 146],
    split: [133, 143, 50, 53],
    brussels: [171, 184, 69, 75],
    helsinki: [171, 184, 71, 77],
    tallinn: [126, 136, 48, 51],
    ljubljana: [102, 110, 44, 48],
    sarajevo: [174, 97, 68, 38],
    sofia: [76, 82, 32, 34],
    bali: [1597000, 87, 587500, 33],
    kualalumpur: [334, 80, 118, 29],
    manila: [6883, 108, 3001, 47],
    phnompenh: [207900, 51, 77400, 19],
    delhi: [4793, 52, 1845, 20],
    kathmandu: [8997, 61, 2802, 19],
    taipei: [6816, 208, 2173, 67],
    shanghai: [872, 131, 326, 49],
    amman: [96, 136, 39, 55],
    dubai: [1061, 290, 422, 115],
    zanzibar: [163100, 61, 69570, 26],
    rio: [607, 108, 233, 41],
    bogota: [199900, 57, 80580, 23],
    antigua: [566, 74, 244, 32],
    sanjose: [45600, 103, 19040, 43],
    montevideo: [2772, 68, 1181, 29],
    quito: [67, 67, 27, 27],
    kingston: [19490, 123, 8483, 54],
    montreal: [332, 232, 131, 92],
    queenstown: [237, 129, 103, 56]
  };
  assert.deepStrictEqual(Object.keys(expected).sort(), Object.keys(math.destinations).sort());
  for (const [place, numbers] of Object.entries(expected)) {
    const standard = math.calculateBudget(place, "standard", 1);
    const saver = math.calculateBudget(place, "saver", 1);
    assert.deepStrictEqual([standard.dailyLocal, standard.dailyUsd, saver.dailyLocal, saver.dailyUsd], numbers, place);
  }
});

test("saver is always cheaper than standard, and standard than splurge", () => {
  for (const place of Object.keys(math.destinations)) {
    const cost = style => math.calculateBudget(place, style, 1).dailyUsd;
    assert.ok(cost("saver") < cost("standard") && cost("standard") < cost("splurge"), place);
  }
});

test("the sample table matches the calculator", () => {
  const page = fs.readFileSync(path.join(__dirname, "../public/budget.html"), "utf8");

  // Sample table: the numbers typed in the page must be the calculator's numbers
  const rows = [...page.matchAll(/destination=(\w+)">([^<]+)<\/a><\/td>\s*<td>.*<\/td>\s*<td>(.*)<\/td>\s*<td>~\$(\d+)<\/td>/g)];
  assert.strictEqual(rows.length, 7);
  for (const [, place, name, local, usd] of rows) {
    const budget = math.calculateBudget(place, "standard", 1);
    const text = local.replace(/&#(\d+);/g, (all, code) => String.fromCharCode(code));
    const expected = [math.destinations[place].name, math.formatMoney(math.destinations[place].symbol, budget.dailyLocal), budget.dailyUsd];
    assert.deepStrictEqual([name, text, Number(usd)], expected);
  }
});

test("every budget adds up", () => {
  for (const place of Object.keys(math.destinations)) {
    for (const style of Object.keys(math.styles)) {
      for (let days = math.minDays; days <= math.maxDays; days++) {
        const budget = math.calculateBudget(place, style, days);
        const sum = key => budget.rows.reduce((total, row) => total + row[key], 0);
        assert.strictEqual(sum("tripUsd"), budget.tripUsd);
        assert.strictEqual(sum("tripLocal"), budget.tripLocal);
        assert.strictEqual(budget.dailyUsd * days, budget.tripUsd);
      }
    }
  }
});

test("only choices on the lists are allowed", () => {
  assert.ok(math.isValidChoice("tokyo", "saver", 1));
  for (const bad of ["constructor", "__proto__", "toString", "", "Tokyo"]) {
    assert.ok(!math.isValidChoice(bad, "saver", 1), bad);
    assert.ok(!math.isValidChoice("tokyo", bad, 1), bad);
  }
  for (const days of [0, 61, 1.5, NaN, "7"]) {
    assert.ok(!math.isValidChoice("tokyo", "saver", days), String(days));
  }
});

test("weak passwords are refused", () => {
  const weak = ["short1!", "123456789", "1234567890", "0987654321", "Password123!", "QWERTYUIOP", "poiuytrewq",
    "aaaaaaaaaaaa", "abababababab", "abcdefghij", "my-joe-rocks", "XJOSEPHx12345", "x".repeat(60) + "abcdefg".repeat(20)];
  for (const password of weak) {
    assert.notStrictEqual(passwordProblem(password, "joe", "joseph@x.co"), "", password);
  }
});

test("good passwords are allowed", () => {
  for (const password of ["lemon kayak 42", "correct horse battery", "Tr0ub4dor&3xyz", "  spaced  out  ", "été à la plage"]) {
    assert.strictEqual(passwordProblem(password, "goodq", "zz@x.co"), "", password);
  }
});

test("every place has a region, weather and months", () => {
  assert.deepStrictEqual(Object.keys(climate).sort(), Object.keys(math.destinations).sort());
  for (const [key, place] of Object.entries(math.destinations)) {
    assert.ok(place.region && /^[A-Z]{3}$/.test(place.currency) && key.length <= 20, key);
    const weather = climate[key];
    for (let month = 0; month < 12; month++) {
      assert.ok(weather.low[month] <= weather.high[month] && weather.low[month] > -30 && weather.high[month] < 50, key);
      assert.ok(weather.rain[month] >= 0 && weather.rain[month] <= 31, key);
    }
    for (const list of [weather.high, weather.low, weather.rain]) {
      assert.strictEqual(list.length, 12, key);
    }
    for (const month of [...weather.busy, ...weather.quiet]) {
      assert.ok(Number.isInteger(month) && month >= 1 && month <= 12, key);
    }
    assert.ok(!weather.busy.some(month => weather.quiet.includes(month)), key);
    assert.ok(Array.isArray(weather.warnings), key);
    for (const warning of weather.warnings) {
      assert.ok(warning.months.length > 0 && warning.months.every(month => Number.isInteger(month) && month >= 1 && month <= 12), key);
      assert.ok(typeof warning.note === "string" && warning.note.length > 5 && !warning.note.includes("—"), key);
    }
  }
});

test("places that share a currency share a rate", () => {
  const rates = {};
  for (const place of Object.values(math.destinations)) {
    rates[place.currency] = rates[place.currency] || place.perDollar;
    assert.strictEqual(place.perDollar, rates[place.currency], place.name);
  }
});

test("your own lodging is checked", () => {
  const good = { kind: "rental", amount: "120.50", per: "night", currency: "USD", nights: "6", people: "2" };
  assert.deepStrictEqual(math.readStay(good, "tokyo").stay, { kind: "rental", amount: 120.5, per: "night", currency: "USD", nights: 6, people: 2 });
  assert.deepStrictEqual(math.readStay({ ...good, currency: "JPY" }, "tokyo").stay.currency, "JPY");
  assert.deepStrictEqual(math.readStay({ kind: "estimate" }, "tokyo"), { stay: null });
  assert.deepStrictEqual(math.readStay({}, "tokyo"), { stay: null });
  assert.deepStrictEqual(math.readStay({ kind: "friends", amount: "<script>" }, "tokyo"), { stay: { kind: "friends" } });
  const bad = [{ kind: "constructor" }, { kind: "__proto__" }, { kind: "Hotel" }, { amount: "0" }, { amount: "-5" }, { amount: "1e3" }, { amount: "1.234" },
    { amount: "12,000" }, { amount: "" }, { amount: "99999999999" }, { amount: "NaN" }, { amount: "0x10" }, { per: "week" }, { per: "" }, { currency: "EUR" },
    { currency: "jpy" }, { currency: "" }, { nights: "0" }, { nights: "61" }, { nights: "1.5" }, { nights: "" }, { people: "0" }, { people: "21" }, { people: "2e1" }];
  for (const change of bad) {
    assert.ok(math.readStay({ ...good, ...change }, "tokyo").problem, JSON.stringify(change));
  }
  assert.ok(math.readStay(good, "atlantis").problem);
});

test("your own lodging replaces the estimate", () => {
  const stay = math.readStay({ kind: "rental", amount: "120", per: "night", currency: "USD", nights: "6", people: "2" }, "tokyo").stay;
  const budget = math.calculateBudget("tokyo", "standard", 7, stay);
  assert.strictEqual(budget.rows[0].tripUsd, 360);
  assert.strictEqual(budget.rows[0].label, "Lodging (your rental)");
  assert.strictEqual(budget.rows.reduce((total, row) => total + row.tripUsd, 0), budget.tripUsd);
  assert.strictEqual(budget.rows.reduce((total, row) => total + row.tripLocal, 0), budget.tripLocal);
  const whole = math.calculateBudget("tokyo", "standard", 7, { ...stay, per: "stay", amount: 720 });
  assert.strictEqual(whole.rows[0].tripUsd, 360);
  const local = math.calculateBudget("tokyo", "standard", 7, { ...stay, currency: "JPY", amount: 15980, people: 1 });
  assert.strictEqual(local.rows[0].tripLocal, 95880);
  assert.strictEqual(local.rows[0].tripUsd, 600);
  assert.strictEqual(math.calculateBudget("tokyo", "standard", 7, { kind: "friends" }).rows[0].tripUsd, 0);
  const plain = math.calculateBudget("tokyo", "standard", 7);
  assert.strictEqual(math.calculateBudget("tokyo", "standard", 7, { kind: "friends" }).tripUsd, plain.tripUsd - plain.rows[0].tripUsd);
});

test("every place has a big and a small picture", () => {
  for (const key of Object.keys(math.destinations)) {
    for (const file of [key + ".jpg", key + "-small.jpg"]) {
      assert.ok(fs.existsSync(path.join(__dirname, "..", "public", "images", file)), "missing public/images/" + file);
    }
  }
});
