// Sample costs and budget math, shared by the browser (budget.js) and the server (budgetRoutes.js)

// ===== Sample data =====
// Daily costs for one person in local currency. The main numbers are for a "Standard" (mid-range) trip,
// and "saver" holds the costs of a budget trip. Lodging is one person's half of a room for two.
// tests/unit.test.js checks the daily totals. Sources for the newer places are in docs/new-places.md.
// region is the group it is listed under. symbol goes in front of amounts.
// perDollar is how much local currency one U.S. dollar buys (a fixed sample rate, not live).
var destinations = {
  tokyo:        { name: "Tokyo, Japan", region: "Asia", currency: "JPY", symbol: "¥", perDollar: 159.8, lodging: 10500, food: 8820, transport: 2330, activities: 9340,
                  saver: { lodging: 3970, food: 3440, transport: 793, activities: 3310 } },
  seoul:        { name: "Seoul, South Korea", region: "Asia", currency: "KRW", symbol: "₩", perDollar: 1328, lodging: 62100, food: 59800, transport: 17600, activities: 30500,
                  saver: { lodging: 24800, food: 23700, transport: 5920, activities: 10600 } },
  amsterdam:    { name: "Amsterdam, Netherlands", region: "Europe", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 93, food: 69, transport: 18, activities: 34,
                  saver: { lodging: 36, food: 28, transport: 7, activities: 14 } },
  santodomingo: { name: "Santo Domingo, Dominican Republic", region: "Latin America and the Caribbean", currency: "DOP", symbol: "RD$", perDollar: 61.36, lodging: 2250, food: 3000, transport: 256, activities: 805,
                  saver: { lodging: 919, food: 1230, transport: 105, activities: 328 } },
  marrakech:    { name: "Marrakech, Morocco", region: "Africa", currency: "MAD", symbol: "MAD ", perDollar: 10.06, lodging: 411, food: 256, transport: 119, activities: 100,
                  saver: { lodging: 153, food: 108, transport: 45, activities: 36 } },
  capetown:     { name: "Cape Town, South Africa", region: "Africa", currency: "ZAR", symbol: "R", perDollar: 17.38, lodging: 1220, food: 1130, transport: 275, activities: 366,
                  saver: { lodging: 411, food: 917, transport: 111, activities: 142 } },
  hanoi:        { name: "Hanoi, Vietnam", region: "Asia", currency: "VND", symbol: "₫", perDollar: 25887, lodging: 571000, food: 547000, transport: 167000, activities: 190000,
                  saver: { lodging: 198000, food: 222000, transport: 49400, activities: 74100 } },
  lima:         { name: "Lima, Peru", region: "Latin America and the Caribbean", currency: "PEN", symbol: "S/", perDollar: 3.47, lodging: 161, food: 99, transport: 20, activities: 30,
                  saver: { lodging: 50, food: 40, transport: 7, activities: 10 } },
  mexicocity:   { name: "Mexico City, Mexico", region: "Latin America and the Caribbean", currency: "MXN", symbol: "MX$", perDollar: 19.64, lodging: 1410, food: 1600, transport: 430, activities: 508,
                  saver: { lodging: 514, food: 550, transport: 147, activities: 183 } },
  bangkok:      { name: "Bangkok, Thailand", region: "Asia", currency: "THB", symbol: "฿", perDollar: 33.87, lodging: 1530, food: 1120, transport: 192, activities: 543,
                  saver: { lodging: 594, food: 429, transport: 66, activities: 198 } },
  prague:       { name: "Prague, Czech Republic", region: "Europe", currency: "CZK", symbol: "Kč ", perDollar: 22.36, lodging: 1510, food: 986, transport: 189, activities: 357,
                  saver: { lodging: 604, food: 432, transport: 65, activities: 151 } },
  sydney:       { name: "Sydney, Australia", region: "Oceania", currency: "AUD", symbol: "A$", perDollar: 1.51, lodging: 139, food: 104, transport: 21, activities: 43,
                  saver: { lodging: 48, food: 40, transport: 7, activities: 17 } },
  london:       { name: "London, United Kingdom", region: "Europe", currency: "GBP", symbol: "£", perDollar: 0.765, lodging: 114, food: 54, transport: 23, activities: 29,
                  saver: { lodging: 42, food: 21, transport: 9, activities: 10 } },
  lisbon:       { name: "Lisbon, Portugal", region: "Europe", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 60, food: 69, transport: 24, activities: 23,
                  saver: { lodging: 26, food: 31, transport: 10, activities: 9 } },
  barcelona:    { name: "Barcelona, Spain", region: "Europe", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 91, food: 54, transport: 18, activities: 31,
                  saver: { lodging: 34, food: 21, transport: 7, activities: 12 } },
  paris:        { name: "Paris, France", region: "Europe", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 131, food: 62, transport: 18, activities: 66,
                  saver: { lodging: 49, food: 24, transport: 7, activities: 23 } },
  rome:         { name: "Rome, Italy", region: "Europe", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 84, food: 78, transport: 20, activities: 34,
                  saver: { lodging: 31, food: 31, transport: 8, activities: 13 } },
  berlin:       { name: "Berlin, Germany", region: "Europe", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 61, food: 85, transport: 17, activities: 21,
                  saver: { lodging: 23, food: 31, transport: 7, activities: 8 } },
  vienna:       { name: "Vienna, Austria", region: "Europe", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 83, food: 51, transport: 17, activities: 34,
                  saver: { lodging: 30, food: 20, transport: 6, activities: 13 } },
  athens:       { name: "Athens, Greece", region: "Europe", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 54, food: 54, transport: 23, activities: 30,
                  saver: { lodging: 22, food: 22, transport: 9, activities: 12 } },
  budapest:     { name: "Budapest, Hungary", region: "Europe", currency: "HUF", symbol: "Ft ", perDollar: 338.7, lodging: 14900, food: 12200, transport: 3280, activities: 6550,
                  saver: { lodging: 5740, food: 4530, transport: 1210, activities: 2420 } },
  krakow:       { name: "Kraków, Poland", region: "Europe", currency: "PLN", symbol: "zł ", perDollar: 4.091, lodging: 146, food: 80, transport: 23, activities: 70,
                  saver: { lodging: 58, food: 34, transport: 10, activities: 24 } },
  copenhagen:   { name: "Copenhagen, Denmark", region: "Europe", currency: "DKK", symbol: "DKK ", perDollar: 6.854, lodging: 547, food: 646, transport: 437, activities: 186,
                  saver: { lodging: 232, food: 263, transport: 165, activities: 73 } },
  stockholm:    { name: "Stockholm, Sweden", region: "Europe", currency: "SEK", symbol: "SEK ", perDollar: 10.28, lodging: 1040, food: 678, transport: 216, activities: 275,
                  saver: { lodging: 423, food: 279, transport: 87, activities: 115 } },
  oslo:         { name: "Oslo, Norway", region: "Europe", currency: "NOK", symbol: "NOK ", perDollar: 9.813, lodging: 647, food: 456, transport: 182, activities: 128,
                  saver: { lodging: 280, food: 222, transport: 77, activities: 58 } },
  reykjavik:    { name: "Reykjavík, Iceland", region: "Europe", currency: "ISK", symbol: "ISK ", perDollar: 125.8, lodging: 16200, food: 6090, transport: 5330, activities: 8370,
                  saver: { lodging: 5660, food: 2540, transport: 2310, activities: 3580 } },
  zurich:       { name: "Zurich, Switzerland", region: "Europe", currency: "CHF", symbol: "CHF ", perDollar: 0.8407, lodging: 140, food: 88, transport: 29, activities: 29,
                  saver: { lodging: 60, food: 38, transport: 13, activities: 13 } },
  split:        { name: "Split, Croatia", region: "Europe", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 74, food: 41, transport: 14, activities: 4,
                  saver: { lodging: 26, food: 16, transport: 6, activities: 2 } },
  brussels:     { name: "Brussels, Belgium", region: "Europe", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 70, food: 63, transport: 16, activities: 22,
                  saver: { lodging: 29, food: 25, transport: 7, activities: 8 } },
  helsinki:     { name: "Helsinki, Finland", region: "Europe", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 69, food: 56, transport: 21, activities: 25,
                  saver: { lodging: 29, food: 23, transport: 8, activities: 11 } },
  tallinn:      { name: "Tallinn, Estonia", region: "Europe", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 47, food: 62, transport: 12, activities: 5,
                  saver: { lodging: 18, food: 22, transport: 5, activities: 3 } },
  ljubljana:    { name: "Ljubljana, Slovenia", region: "Europe", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 47, food: 25, transport: 18, activities: 12,
                  saver: { lodging: 20, food: 11, transport: 8, activities: 5 } },
  sarajevo:     { name: "Sarajevo, Bosnia and Herzegovina", region: "Europe", currency: "BAM", symbol: "KM ", perDollar: 1.793, lodging: 47, food: 95, transport: 12, activities: 20,
                  saver: { lodging: 18, food: 37, transport: 5, activities: 8 } },
  sofia:        { name: "Sofia, Bulgaria", region: "Europe", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 35, food: 28, transport: 8, activities: 5,
                  saver: { lodging: 15, food: 11, transport: 3, activities: 3 } },
  bali:         { name: "Bali, Indonesia", region: "Asia", currency: "IDR", symbol: "Rp ", perDollar: 18360, lodging: 682000, food: 582000, transport: 150000, activities: 183000,
                  saver: { lodging: 235000, food: 235000, transport: 50400, activities: 67100 } },
  kualalumpur:  { name: "Kuala Lumpur, Malaysia", region: "Asia", currency: "MYR", symbol: "RM", perDollar: 4.127, lodging: 149, food: 105, transport: 25, activities: 55,
                  saver: { lodging: 52, food: 37, transport: 7, activities: 22 } },
  manila:       { name: "Manila, Philippines", region: "Asia", currency: "PHP", symbol: "₱", perDollar: 63.74, lodging: 3130, food: 1760, transport: 853, activities: 1140,
                  saver: { lodging: 1350, food: 795, transport: 306, activities: 550 } },
  phnompenh:    { name: "Phnom Penh, Cambodia", region: "Asia", currency: "KHR", symbol: "KHR ", perDollar: 4078, lodging: 48900, food: 93800, transport: 32600, activities: 32600,
                  saver: { lodging: 16300, food: 36700, transport: 12200, activities: 12200 } },
  delhi:        { name: "Delhi, India", region: "Asia", currency: "INR", symbol: "₹", perDollar: 92.26, lodging: 1810, food: 1570, transport: 393, activities: 1020,
                  saver: { lodging: 642, food: 642, transport: 160, activities: 401 } },
  kathmandu:    { name: "Kathmandu, Nepal", region: "Asia", currency: "NPR", symbol: "NPR ", perDollar: 147.6, lodging: 5160, food: 1850, transport: 927, activities: 1060,
                  saver: { lodging: 1400, food: 765, transport: 255, activities: 382 } },
  taipei:       { name: "Taipei, Taiwan", region: "Asia", currency: "TWD", symbol: "NT$", perDollar: 32.91, lodging: 4960, food: 928, transport: 352, activities: 576,
                  saver: { lodging: 1470, food: 351, transport: 128, activities: 224 } },
  shanghai:     { name: "Shanghai, China", region: "Asia", currency: "CNY", symbol: "CN¥", perDollar: 6.65, lodging: 543, food: 248, transport: 27, activities: 54,
                  saver: { lodging: 193, food: 100, transport: 13, activities: 20 } },
  amman:        { name: "Amman, Jordan", region: "Middle East", currency: "JOD", symbol: "JD ", perDollar: 0.709, lodging: 29, food: 34, transport: 14, activities: 19,
                  saver: { lodging: 11, food: 14, transport: 6, activities: 8 } },
  dubai:        { name: "Dubai, United Arab Emirates", region: "Middle East", currency: "AED", symbol: "AED ", perDollar: 3.672, lodging: 605, food: 342, transport: 46, activities: 68,
                  saver: { lodging: 241, food: 144, transport: 15, activities: 22 } },
  zanzibar:     { name: "Zanzibar, Tanzania", region: "Africa", currency: "TZS", symbol: "TSh ", perDollar: 2673, lodging: 51400, food: 60300, transport: 24600, activities: 26800,
                  saver: { lodging: 23200, food: 25500, transport: 9270, activities: 11600 } },
  rio:          { name: "Rio de Janeiro, Brazil", region: "Latin America and the Caribbean", currency: "BRL", symbol: "R$", perDollar: 5.563, lodging: 306, food: 163, transport: 36, activities: 102,
                  saver: { lodging: 119, food: 62, transport: 16, activities: 36 } },
  bogota:       { name: "Bogotá, Colombia", region: "Latin America and the Caribbean", currency: "COP", symbol: "COP$", perDollar: 3508, lodging: 73800, food: 64600, transport: 24600, activities: 36900,
                  saver: { lodging: 29000, food: 25800, transport: 9680, activities: 16100 } },
  antigua:      { name: "Antigua, Guatemala", region: "Latin America and the Caribbean", currency: "GTQ", symbol: "Q", perDollar: 7.644, lodging: 168, food: 191, transport: 92, activities: 115,
                  saver: { lodging: 76, food: 76, transport: 38, activities: 54 } },
  sanjose:      { name: "San José, Costa Rica", region: "Latin America and the Caribbean", currency: "CRC", symbol: "₡", perDollar: 442.7, lodging: 18600, food: 11800, transport: 7220, activities: 7980,
                  saver: { lodging: 7860, food: 4970, transport: 2900, activities: 3310 } },
  montevideo:   { name: "Montevideo, Uruguay", region: "Latin America and the Caribbean", currency: "UYU", symbol: "UYU$", perDollar: 40.73, lodging: 1190, food: 725, transport: 231, activities: 626,
                  saver: { lodging: 357, food: 247, transport: 55, activities: 522 } },
  quito:        { name: "Quito, Ecuador", region: "Latin America and the Caribbean", currency: "USD", symbol: "$", perDollar: 1, lodging: 19, food: 29, transport: 5, activities: 14,
                  saver: { lodging: 8, food: 12, transport: 2, activities: 5 } },
  kingston:     { name: "Kingston, Jamaica", region: "Latin America and the Caribbean", currency: "JMD", symbol: "J$", perDollar: 157.2, lodging: 8220, food: 5830, transport: 3850, activities: 1590,
                  saver: { lodging: 3580, food: 2520, transport: 1720, activities: 663 } },
  montreal:     { name: "Montreal, Canada", region: "North America", currency: "CAD", symbol: "CA$", perDollar: 1.427, lodging: 186, food: 87, transport: 29, activities: 30,
                  saver: { lodging: 72, food: 35, transport: 11, activities: 13 } },
  queenstown:   { name: "Queenstown, New Zealand", region: "Oceania", currency: "NZD", symbol: "NZ$", perDollar: 1.837, lodging: 89, food: 98, transport: 16, activities: 34,
                  saver: { lodging: 40, food: 41, transport: 7, activities: 15 } }
};

// How much each spending style changes every category (1 = same as standard)
var styles = {
  saver:    { name: "Saver" },      // every place has its own saver costs
  standard: { name: "Standard", lodging: 1, food: 1, transport: 1, activities: 1 },
  splurge:  { name: "Splurge", lodging: 2.5, food: 2, transport: 1.8, activities: 2 }
};

// The four categories, in the order they are shown
var categories = [
  { key: "lodging", label: "Lodging" },
  { key: "food", label: "Food" },
  { key: "transport", label: "Local transport" },
  { key: "activities", label: "Activities" }
];

// Trip length limits (the same numbers are on the input in budget.html)
var minDays = 1;
var maxDays = 60;

// Where someone can say they are staying, instead of using our lodging estimate
var stayKinds = {
  hotel:   { name: "Hotel", label: "your hotel" },
  rental:  { name: "Airbnb or rental", label: "your rental" },
  hostel:  { name: "Hostel", label: "your hostel" },
  friends: { name: "Friends or family", label: "friends or family" }      // free, so no price is asked
};
var maxPeople = 20;

// ===== Your own lodging =====
// Checks what someone typed about where they are staying. Used by the page and again by the server.
// "form" has text from the form: kind, amount, per ("night" or "stay"), currency, nights, people.
// Returns { stay: null } for our estimate, { stay: {...} } for a stay we can use, or { problem: "..." }.
function readStay(form, destinationKey) {
  var kind = String(form.kind || "");
  if (kind === "" || kind === "estimate") {
    return { stay: null };
  }
  if (!Object.hasOwn(stayKinds, kind)) {
    return { problem: "Pick where you are staying from the list." };
  }
  if (kind === "friends") {
    return { stay: { kind: kind } };
  }

  var amountText = String(form.amount || "").trim();
  var nightsText = String(form.nights || "").trim();
  var peopleText = String(form.people || "").trim();
  var currency = String(form.currency || "");
  var per = String(form.per || "");
  var place = destinations[destinationKey];

  if (!/^\d{1,10}(\.\d{1,2})?$/.test(amountText) || Number(amountText) <= 0) {
    return { problem: "Enter what your stay costs, a number above zero with up to two decimals." };
  }
  if (per !== "night" && per !== "stay") {
    return { problem: "Pick per night or for the whole stay." };
  }
  if (!place || (currency !== "USD" && currency !== place.currency)) {
    return { problem: "Pick U.S. dollars or the local money for the price." };
  }
  if (!/^\d{1,2}$/.test(nightsText) || Number(nightsText) < 1 || Number(nightsText) > maxDays) {
    return { problem: "Enter a whole number of nights from 1 to " + maxDays + "." };
  }
  if (!/^\d{1,2}$/.test(peopleText) || Number(peopleText) < 1 || Number(peopleText) > maxPeople) {
    return { problem: "Enter how many people share the cost, from 1 to " + maxPeople + "." };
  }
  return { stay: { kind: kind, amount: Number(amountText), per: per, currency: currency, nights: Number(nightsText), people: Number(peopleText) } };
}

// One person's lodging for the whole stay, in local money and in dollars (whole numbers)
function stayCost(stay, place) {
  if (stay.kind === "friends") {
    return { local: 0, usd: 0 };
  }
  var total = (stay.per === "night" ? stay.amount * stay.nights : stay.amount) / stay.people;
  var local = stay.currency === "USD" ? total * place.perDollar : total;
  return { local: Math.round(local), usd: Math.round(local / place.perDollar) };
}

// ===== The math =====
// Works out a trip budget. It only does math, so it never touches the page.
// "stay" is optional: someone's own lodging from readStay, used instead of our estimate.
function calculateBudget(destinationKey, styleKey, days, stay) {
  var place = destinations[destinationKey];
  var style = styles[styleKey];
  var budget = { dailyLocal: 0, dailyUsd: 0, tripLocal: 0, tripUsd: 0, rows: [], ownStay: Boolean(stay) };

  categories.forEach(function (category) {
    // Round each day first, then multiply, so the rows always add up to the totals shown
    // Saver uses the place's own budget costs. The other styles change the standard costs.
    var exactLocal = Object.hasOwn(place, styleKey) ? place[styleKey][category.key] : place[category.key] * style[category.key];
    var dailyLocal = Math.round(exactLocal);
    var dailyUsd = Math.round(exactLocal / place.perDollar);
    var row = { label: category.label, tripLocal: dailyLocal * days, tripUsd: dailyUsd * days };

    // Their own lodging replaces our estimate for the whole trip
    if (stay && category.key === "lodging") {
      var own = stayCost(stay, place);
      row = { label: "Lodging (" + stayKinds[stay.kind].label + ")", tripLocal: own.local, tripUsd: own.usd };
      dailyLocal = 0;
      dailyUsd = 0;
    }

    budget.rows.push(row);
    budget.dailyLocal += dailyLocal;
    budget.dailyUsd += dailyUsd;
    budget.tripLocal += row.tripLocal;
    budget.tripUsd += row.tripUsd;
  });

  // With their own lodging the trip total comes first, and the day is an average of it
  if (stay) {
    budget.dailyLocal = Math.round(budget.tripLocal / days);
    budget.dailyUsd = Math.round(budget.tripUsd / days);
  }
  return budget;
}

// Turns 11000 into "¥11,000"
function formatMoney(symbol, amount) {
  return symbol + amount.toLocaleString("en-US");
}

// True only for choices that are really on our lists. hasOwn matters: a plain lookup would also
// accept built-in names like "constructor".
function isValidChoice(destinationKey, styleKey, days) {
  return Object.hasOwn(destinations, destinationKey) &&
    Object.hasOwn(styles, styleKey) &&
    Number.isInteger(days) && days >= minDays && days <= maxDays;
}

// Lets the server use this file too (browsers do not have "module")
if (typeof module !== "undefined") {
  module.exports = { destinations, styles, categories, minDays, maxDays, stayKinds, maxPeople, readStay, stayCost, calculateBudget, formatMoney, isValidChoice };
}
