// Trip budget calculator for budget.html

// ===== Sample data =====
// Daily costs for one person in local currency, for a "standard" trip.
// Each destination adds up to the daily cost in the Sample Trip Budgets table.
// perDollar is how much local currency one U.S. dollar buys (a fixed sample rate, not live).
var destinations = {
  tokyo:        { name: "Tokyo, Japan", symbol: "¥", perDollar: 151.5, lodging: 5500, food: 2500, transport: 1500, activities: 1500 },
  seoul:        { name: "Seoul, South Korea", symbol: "₩", perDollar: 1370, lodging: 40000, food: 22000, transport: 8000, activities: 15000 },
  amsterdam:    { name: "Amsterdam, Netherlands", symbol: "€", perDollar: 0.93, lodging: 42, food: 27, transport: 10, activities: 16 },
  santodomingo: { name: "Santo Domingo, Dominican Republic", symbol: "RD$", perDollar: 58.7, lodging: 1600, food: 1100, transport: 400, activities: 600 }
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

// ===== The page =====
document.addEventListener("DOMContentLoaded", function () {
  var form = document.querySelector(".calc-form");
  var daysInput = document.querySelector("#calc-days");
  var daysError = document.querySelector("#calc-days-error");
  var numbers = document.querySelector(".calc-numbers");
  var emptyMessage = document.querySelector(".calc-empty");
  var table = document.querySelector(".calc-table");
  var tableBody = document.querySelector(".calc-table tbody");

  // Puts text into one element on the page
  function setText(selector, text) {
    document.querySelector(selector).textContent = text;
  }

  // Reads the form, checks it, and shows the new budget
  function updateBudget() {
    var days = Number(daysInput.value);
    var daysAreValid = Number.isInteger(days) && days >= minDays && days <= maxDays;

    // Bad number of days: explain it and hide the old results so they cannot be mistaken for new ones
    daysInput.setAttribute("aria-invalid", daysAreValid ? "false" : "true");
    var message = daysAreValid ? "" : "Enter a whole number of days from " + minDays + " to " + maxDays + ".";
    if (daysError.textContent !== message) {
      daysError.textContent = message;   // only when it changes, so screen readers do not repeat it
    }
    numbers.hidden = !daysAreValid;
    table.hidden = !daysAreValid;
    emptyMessage.hidden = daysAreValid;
    if (!daysAreValid) {
      return;
    }

    var destinationKey = form.elements.destination.value;
    var styleKey = form.elements.style.value;
    var place = destinations[destinationKey];
    var budget = calculateBudget(destinationKey, styleKey, days);

    // Big total and the sentence under it
    setText(".calc-total", "$" + budget.tripUsd.toLocaleString("en-US"));
    setText(".calc-summary", days + (days === 1 ? " day" : " days") + " in " + place.name + " (" + styles[styleKey].name + " style)");
    setText(".calc-daily", "About $" + budget.dailyUsd.toLocaleString("en-US") + " or " + formatMoney(place.symbol, budget.dailyLocal) + " per day");

    // One table row for each category
    tableBody.textContent = "";
    budget.rows.forEach(function (row) {
      var tr = document.createElement("tr");
      var heading = document.createElement("th");
      heading.scope = "row";
      heading.textContent = row.label;
      tr.appendChild(heading);

      [formatMoney(place.symbol, row.tripLocal), formatMoney("$", row.tripUsd)].forEach(function (text) {
        var cell = document.createElement("td");
        cell.textContent = text;
        tr.appendChild(cell);
      });
      tableBody.appendChild(tr);
    });

    // Totals at the bottom of the table
    setText(".calc-total-local", formatMoney(place.symbol, budget.tripLocal));
    setText(".calc-total-usd", formatMoney("$", budget.tripUsd));
  }

  // Update whenever anything in the form changes
  form.addEventListener("input", updateBudget);

  // Pressing Enter should not reload the page
  form.addEventListener("submit", function (event) {
    event.preventDefault();
  });

  // Show a budget right away
  updateBudget();
  document.querySelector(".calc").hidden = false;
});
