// Currency converter on budget.html, and the "at today's rate" line in the calculator.
// The rates come from our own server (/rates), which gets them from official sources.

// Turns "2026-12-01" into "December 1, 2026"
function formatRateDate(date) {
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

// Amounts under 100 show cents, bigger ones are rounded to whole numbers, and tiny ones show three digits
function formatAmount(amount) {
  if (amount > 0 && amount < 0.1) {
    return amount.toLocaleString("en-US", { maximumSignificantDigits: 3 });
  }
  var digits = amount < 100 ? 2 : 0;
  return amount.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

// budget.js announces every budget, including the first one, which can come before the code below is ready
var latestTrip = null;
document.addEventListener("budgetchange", function (event) {
  latestTrip = event.detail;
});

// "JPY" to "JPY, Japanese Yen". The browser knows the names.
function currencyLabel(code) {
  try {
    return code + ", " + new Intl.DisplayNames("en", { type: "currency" }).of(code);
  } catch (err) {
    return code;
  }
}

document.addEventListener("DOMContentLoaded", function () {
  var form = document.querySelector(".convert-form");
  var amountInput = document.querySelector("#convert-amount");
  var fromSelect = document.querySelector("#convert-from");
  var toSelect = document.querySelector("#convert-to");
  var result = document.querySelector(".convert-result");
  var detail = document.querySelector(".convert-detail");
  var note = document.querySelector(".convert-note");
  var todayLine = document.querySelector(".calc-today");

  // Dollars first, then every currency our places use, A to Z
  var codes = Array.from(new Set(Object.keys(destinations).map(function (key) {
    return destinations[key].currency;
  }))).filter(function (code) {
    return code !== "USD";
  }).sort();
  ["USD"].concat(codes).forEach(function (code) {
    fromSelect.appendChild(new Option(currencyLabel(code), code, code === "USD", code === "USD"));
    toSelect.appendChild(new Option(currencyLabel(code), code, code === "JPY", code === "JPY"));
  });

  // Shown right away, so the page does not jump when the rates arrive
  var box = document.querySelector(".convert");
  box.hidden = false;
  box.classList.add("is-loading");
  result.textContent = "Getting today's rates";

  var rates = null;        // for example { USD: 1, JPY: 159.64 }

  // Shows the converted amount
  function updateConversion() {
    var amount = Number(amountInput.value);
    var isValid = amountInput.value !== "" && Number.isFinite(amount) && amount >= 0 && amount <= 1000000000;

    amountInput.setAttribute("aria-invalid", isValid ? "false" : "true");
    if (!isValid) {
      result.textContent = "Enter an amount from 0 to 1,000,000,000.";
      detail.textContent = "";
      return;
    }

    // Every rate is "how much one U.S. dollar buys", so go through dollars
    var from = fromSelect.value;
    var to = toSelect.value;
    var one = rates[to] / rates[from];
    if (!Number.isFinite(one)) {
      // For example when the page is newer than a server that is still running
      result.textContent = "That rate is not available right now.";
      detail.textContent = "";
      return;
    }
    result.textContent = formatAmount(amount * one) + " " + to;
    detail.textContent = "1 " + from + " = " + one.toLocaleString("en-US", { maximumSignificantDigits: 5 }) + " " + to;
  }

  // Shows the calculator's total at today's rate
  function updateToday() {
    todayLine.hidden = !latestTrip || !rates || !rates.live || !rates[latestTrip.currency] || latestTrip.currency === "USD";
    if (!todayLine.hidden) {
      todayLine.textContent = "At today's exchange rate: about $" + Math.round(latestTrip.tripLocal / rates[latestTrip.currency]).toLocaleString("en-US");
    }
  }
  document.addEventListener("budgetchange", updateToday);

  // Get the rates from our server
  fetch("/rates")
    .then(function (response) {
      if (!response.ok) {
        throw new Error("Could not get the rates");
      }
      return response.json();
    })
    .then(function (answer) {
      rates = Object.assign({ USD: 1, live: answer.live }, answer.rates);

      // Where the rates came from. The link is built safely, without HTML.
      note.textContent = answer.live ? answer.label : "Live rates are not available right now, so these are sample rates.";
      if (answer.live) {
        var link = document.createElement("a");
        link.href = answer.sourceUrl;
        link.textContent = answer.source;
        note.append(link, ", " + formatRateDate(answer.date) + ". Banks and cards may charge a different rate.");
      }

      updateConversion();
      updateToday();
      box.classList.remove("is-loading");
    })
    .catch(function () {
      // No rates at all, so the converter goes away and the calculator still works
      box.hidden = true;
    });

  form.addEventListener("input", updateConversion);
  form.addEventListener("submit", function (event) {
    event.preventDefault();
  });

  // Swap button: trade the two currencies
  document.querySelector(".convert-swap").addEventListener("click", function () {
    var from = fromSelect.value;
    fromSelect.value = toSelect.value;
    toSelect.value = from;
    updateConversion();
  });
});
