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

  // Shows the total. A new number rolls to its value (rollTo is in tools.js).
  function showTotal(text) {
    rollTo(document.querySelector(".calc-total"), text);
  }

  // Fades the photo in the page header to the chosen place. Places without a picture show the coast.
  var placePhotos = ["tokyo", "seoul", "marrakech", "capetown"];
  var shownPhoto = "tokyo";      // the one already in budget.html
  function showPhoto(destinationKey) {
    var name = placePhotos.includes(destinationKey) ? destinationKey : "coast";
    if (name === shownPhoto) {
      return;
    }
    shownPhoto = name;

    var photos = document.querySelectorAll(".page-head-photo");
    var current = photos[photos.length - 1];
    var next = current.cloneNode();
    next.classList.add("is-coming");
    next.addEventListener("load", function () {
      if (shownPhoto !== name) {
        next.remove();      // something else was picked while this one was loading
        return;
      }
      void next.offsetWidth;      // lets the fade start from see-through
      next.classList.remove("is-coming");
      setTimeout(function () {
        // Keep only the newest photo, even if several were picked quickly
        document.querySelectorAll(".page-head-photo").forEach(function (photo) {
          if (photo !== next && shownPhoto === name && next.isConnected) {
            photo.remove();
          }
        });
      }, 700);
    });
    next.addEventListener("error", function () {
      next.remove();
    });
    next.srcset = name === "coast" ? "/images/coast-small.jpg 1000w, /images/coast.jpg 1672w"
      : "/images/" + name + "-small.jpg 900w, /images/" + name + ".jpg 1536w";
    next.src = "/images/" + name + ".jpg";
    current.after(next);
  }

  // ===== Where are you staying =====
  var stayKind = form.elements.stayKind;
  var stayDetails = document.querySelector(".stay-details");
  var stayError = document.querySelector("#stay-error");
  var stayNote = document.querySelector(".stay-note");
  var nightsInput = form.elements.stayNights;
  var nightsTouched = false;      // once someone changes the nights, the trip length stops changing them

  // Dollars, and the local money when it is different
  function fillStayCurrencies(place) {
    var select = form.elements.stayCurrency;
    var wasLocal = select.value !== "" && select.value !== "USD";
    select.textContent = "";
    select.appendChild(new Option("USD ($)", "USD"));
    if (place.currency !== "USD") {
      select.appendChild(new Option(place.currency + " (" + place.symbol.trim() + ")", place.currency, wasLocal, wasLocal));
    }
  }

  // Checks the stay boxes. Returns the stay, null for our estimate, or false when something is wrong.
  function readStayBoxes(destinationKey, days) {
    var kind = stayKind.value;
    var needsPrice = kind === "hotel" || kind === "rental" || kind === "hostel";
    stayDetails.hidden = !needsPrice;
    if (!nightsTouched) {
      nightsInput.value = days;
    }
    var result = readStay({
      kind: kind, amount: form.elements.stayAmount.value, per: form.elements.stayPer.value, currency: form.elements.stayCurrency.value,
      nights: nightsInput.value, people: form.elements.stayPeople.value
    }, destinationKey);

    // An empty price is not an error yet, the person just has not typed it
    var isWaiting = needsPrice && form.elements.stayAmount.value.trim() === "";
    var message = result.problem && !isWaiting ? result.problem : "";
    if (stayError.textContent !== message) {
      stayError.textContent = message;
    }
    ["stayNights", "stayPeople"].forEach(function (name) {
      form.elements[name].setAttribute("aria-invalid", message && !isWaiting && form.elements[name].matches(":invalid") ? "true" : "false");
    });
    form.elements.stayAmount.setAttribute("aria-invalid", message && !/^\d{1,10}(\.\d{1,2})?$/.test(form.elements.stayAmount.value.trim()) ? "true" : "false");
    stayNote.textContent = isWaiting ? "Type your price to use it. Until then, our estimate is used."
      : result.stay ? "Used instead of our lodging estimate." : "";
    if (isWaiting) {
      return null;
    }
    return result.problem ? false : result.stay;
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
    var destinationKey = form.elements.destination.value;
    var styleKey = form.elements.style.value;
    var place = destinations[destinationKey];
    fillStayCurrencies(place);
    var stay = daysAreValid ? readStayBoxes(destinationKey, days) : null;
    var isValid = daysAreValid && stay !== false;

    numbers.hidden = !isValid;
    table.hidden = !isValid;
    emptyMessage.hidden = isValid;
    saveButton.disabled = !isValid;
    if (!isValid) {
      return;
    }
    var budget = calculateBudget(destinationKey, styleKey, days, stay || undefined);

    showPhoto(destinationKey);

    // Copy the choices into the save form (the server checks them again and works out the cost itself)
    saveForm.elements.destination.value = destinationKey;
    saveForm.elements.days.value = days;
    saveForm.elements.style.value = styleKey;
    ["Kind", "Amount", "Per", "Currency", "Nights", "People"].forEach(function (part) {
      saveForm.elements["stay" + part].value = stay ? form.elements["stay" + part].value : "";
    });
    saveForm.elements.stayKind.value = stay ? stay.kind : "estimate";

    // Big total and the sentence under it
    showTotal("$" + budget.tripUsd.toLocaleString("en-US"));
    setText(".calc-summary", days + (days === 1 ? " day" : " days") + " in " + place.name + " (" + styles[styleKey].name + " style" + (stay ? ", " + stayKinds[stay.kind].label : "") + ")");
    setText(".calc-daily", (stay ? "On average about $" : "About $") + budget.dailyUsd.toLocaleString("en-US") +
      (place.currency === "USD" ? "" : " or " + formatMoney(place.symbol, budget.dailyLocal)) + " per day");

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
      tr.style.setProperty("--share", Math.round(row.tripUsd / budget.tripUsd * 100) + "%");   // line under the row
      tableBody.appendChild(tr);
    });

    // Totals at the bottom of the table
    setText(".calc-total-local", formatMoney(place.symbol, budget.tripLocal));
    setText(".calc-total-usd", formatMoney("$", budget.tripUsd));

    // Tell converter.js, which shows the total at today's exchange rate
    document.dispatchEvent(new CustomEvent("budgetchange", { detail: { tripLocal: budget.tripLocal, currency: place.currency } }));
  }

  // Update whenever anything in the form changes
  form.addEventListener("input", function (event) {
    if (event.target === nightsInput) {
      nightsTouched = true;
    }
    updateBudget();
  });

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

  // The budget finder on the landing page also sends days and a style, checked the same way
  var linkedDays = new URLSearchParams(location.search).get("days");
  if (linkedDays !== null && /^\d{1,2}$/.test(linkedDays) && Number(linkedDays) >= minDays && Number(linkedDays) <= maxDays) {
    daysInput.value = linkedDays;
  }
  var linkedStyle = new URLSearchParams(location.search).get("style");
  if (linkedStyle !== null && Object.hasOwn(styles, linkedStyle)) {
    form.elements.style.value = linkedStyle;
  }

  // Show a budget right away
  updateBudget();
  document.querySelector(".calc").hidden = false;
});
