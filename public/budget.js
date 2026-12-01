// Runs the calculator on budget.html (the costs and math are in budgetMath.js)

// ===== The page =====
document.addEventListener("DOMContentLoaded", function () {
  var form = document.querySelector(".calc-form");
  var daysInput = document.querySelector("#calc-days");
  var daysError = document.querySelector("#calc-days-error");
  var numbers = document.querySelector(".calc-numbers");
  var emptyMessage = document.querySelector(".calc-empty");
  var table = document.querySelector(".calc-table");
  var saveForm = document.querySelector(".save-form");
  var saveButton = saveForm.querySelector("button");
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
    saveButton.disabled = !daysAreValid;
    if (!daysAreValid) {
      return;
    }

    var destinationKey = form.elements.destination.value;
    var styleKey = form.elements.style.value;
    var place = destinations[destinationKey];
    var budget = calculateBudget(destinationKey, styleKey, days);

    // Copy the choices into the save form (the server checks them again and works out the cost itself)
    saveForm.elements.destination.value = destinationKey;
    saveForm.elements.days.value = days;
    saveForm.elements.style.value = styleKey;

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

    // Tell converter.js, which shows the total at today's exchange rate
    document.dispatchEvent(new CustomEvent("budgetchange", { detail: { tripLocal: budget.tripLocal, currency: place.currency } }));
  }

  // Update whenever anything in the form changes
  form.addEventListener("input", updateBudget);

  // Pressing Enter should not reload the page
  form.addEventListener("submit", function (event) {
    event.preventDefault();
  });

  // The landing page links here with a place already chosen, for example budget.html?destination=seoul
  // Only places on our list are used, anything else in the link is ignored
  var linkedPlace = new URLSearchParams(location.search).get("destination");
  if (linkedPlace !== null && Object.hasOwn(destinations, linkedPlace)) {
    form.elements.destination.value = linkedPlace;
  }

  // Show a budget right away
  updateBudget();
  document.querySelector(".calc").hidden = false;
});
