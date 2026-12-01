// Sample costs and budget math, shared by the browser (budget.js) and the server (budgetRoutes.js)

// ===== Sample data =====
// Daily costs for one person in local currency, for a "standard" trip.
// Each destination adds up to the daily cost in the Sample Trip Budgets table.
// perDollar is how much local currency one U.S. dollar buys (a fixed sample rate, not live).
var destinations = {
  tokyo:        { name: "Tokyo, Japan", currency: "JPY", symbol: "¥", perDollar: 151.5, lodging: 5500, food: 2500, transport: 1500, activities: 1500 },
  seoul:        { name: "Seoul, South Korea", currency: "KRW", symbol: "₩", perDollar: 1370, lodging: 40000, food: 22000, transport: 8000, activities: 15000 },
  amsterdam:    { name: "Amsterdam, Netherlands", currency: "EUR", symbol: "€", perDollar: 0.93, lodging: 42, food: 27, transport: 10, activities: 16 },
  santodomingo: { name: "Santo Domingo, Dominican Republic", currency: "DOP", symbol: "RD$", perDollar: 58.7, lodging: 1600, food: 1100, transport: 400, activities: 600 }
};

// How much each spending style changes every category (1 = same as standard)
var styles = {
  saver:    { name: "Saver", lodging: 0.6, food: 0.75, transport: 0.9, activities: 0.5 },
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

// ===== The math =====
// Works out a trip budget. It only does math, so it never touches the page.
function calculateBudget(destinationKey, styleKey, days) {
  var place = destinations[destinationKey];
  var style = styles[styleKey];
  var budget = { dailyLocal: 0, dailyUsd: 0, tripLocal: 0, tripUsd: 0, rows: [] };

  categories.forEach(function (category) {
    // Round each day first, then multiply, so the rows always add up to the totals shown
    var exactLocal = place[category.key] * style[category.key];
    var dailyLocal = Math.round(exactLocal);
    var dailyUsd = Math.round(exactLocal / place.perDollar);
    var row = { label: category.label, tripLocal: dailyLocal * days, tripUsd: dailyUsd * days };

    budget.rows.push(row);
    budget.dailyLocal += dailyLocal;
    budget.dailyUsd += dailyUsd;
    budget.tripLocal += row.tripLocal;
    budget.tripUsd += row.tripUsd;
  });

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
  module.exports = { destinations, styles, minDays, maxDays, calculateBudget, formatMoney, isValidChoice };
}
