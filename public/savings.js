// Savings goal page: turns a trip and a leaving date into an amount to save each week

document.addEventListener("DOMContentLoaded", function () {
  var form = document.querySelector(".savings-form");
  var results = document.querySelector(".savings-results");
  var problem = document.querySelector(".savings-problem");
  var slider = document.querySelector("#savings-slider");
  var list = document.querySelector(".savings-steps");
  var day = 24 * 60 * 60 * 1000;      // one day in milliseconds
  var plan = null;                    // what is being planned, or null when a box is wrong

  function setText(selector, text) {
    document.querySelector(selector).textContent = text;
  }

  // Dates are handled as midnight UTC, so clock changes never add or lose a day
  function today() {
    var now = new Date();
    return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function dateText(time) {
    return new Date(time).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  }

  function inputDate(time) {
    return new Date(time).toISOString().slice(0, 10);
  }

  // Reads the form. Returns null when something is not allowed.
  function readPlan() {
    var days = readWhole(form.elements.days, minDays, maxDays);
    var extra = readWhole(form.elements.extra, 0, 100000);
    var saved = readWhole(form.elements.saved, 0, 1000000);
    var leave = Date.parse(form.elements.date.value + "T00:00:00Z");
    var dateIsValid = leave > today() && leave <= today() + 3653 * day;
    form.elements.date.setAttribute("aria-invalid", dateIsValid ? "false" : "true");
    if (isNaN(days) || isNaN(extra) || isNaN(saved) || !dateIsValid) {
      return null;
    }

    var key = form.elements.destination.value;
    var trip = calculateBudget(key, form.elements.style.value, days).tripUsd;
    var daysLeft = Math.round((leave - today()) / day);
    return {
      key: key, days: days, trip: trip, extra: extra, saved: saved, goal: trip + extra, leave: leave,
      missing: Math.max(0, trip + extra - saved),
      weeks: Math.max(1, Math.floor(daysLeft / 7)),
      isSoon: daysLeft < 7      // less than a week left, so "a week" would be wrong
    };
  }

  // Dates when a quarter, half, three quarters and all of it are saved, at a weekly amount
  function showSteps(weekly) {
    list.textContent = "";
    [0.25, 0.5, 0.75, 1].forEach(function (part) {
      var amount = Math.ceil(plan.goal * part);
      var isDone = plan.saved >= amount;
      var weeks = Math.ceil((amount - plan.saved) / weekly);
      var item = make("li", isDone ? "is-done" : "");
      item.append(make("strong", "", dollars(amount)), make("span", "", isDone ? "Already there" : dateText(today() + weeks * 7 * day)));
      list.appendChild(item);
    });
  }

  // The "what if" slider
  function updateSlider() {
    if (!plan || plan.missing === 0) {
      return;
    }
    var weekly = Number(slider.value);
    var ready = today() + Math.ceil(plan.missing / weekly) * 7 * day;
    var isLate = ready > plan.leave;
    setText(".savings-weekly", dollars(weekly));
    slider.setAttribute("aria-valuetext", dollars(weekly) + " a week");
    setText(".savings-ready", "Ready by " + dateText(ready) + (isLate ? ". That is after you leave, so save more or pick a later date." : ", in time for your trip."));
    document.querySelector(".savings-ready").classList.toggle("is-late", isLate);
    showSteps(weekly);
  }

  function update() {
    plan = readPlan();
    results.hidden = !plan;
    problem.textContent = plan ? "" : "Check the days (1 to 60), whole dollar amounts, and a leaving date after today.";
    if (!plan) {
      return;
    }

    var weekly = Math.ceil(plan.missing / plan.weeks);
    var isDone = plan.missing === 0;
    rollTo(document.querySelector(".savings-big"), isDone ? "Done" : dollars(weekly));
    setText(".savings-per", isDone ? "You have enough for this trip."
      : plan.isSoon ? "to save before " + dateText(plan.leave)
        : "a week for " + plan.weeks + (plan.weeks === 1 ? " week" : " weeks") + ", until " + dateText(plan.leave));
    setText(".savings-sum", dollars(plan.trip) + " for " + dayText(plan.days) + " in " + city(plan.key) +
      (plan.extra ? ", plus " + dollars(plan.extra) + " for flights and extras" : "") + ". Your goal is " + dollars(plan.goal) + ".");
    setText(".savings-have", dollars(Math.min(plan.saved, plan.goal)) + " of " + dollars(plan.goal) + " saved");
    document.querySelector(".savings-route").style.setProperty("--saved", Math.min(1, plan.saved / plan.goal));

    document.querySelector(".savings-what-if").hidden = isDone || plan.isSoon;
    if (!isDone && !plan.isSoon) {
      slider.max = Math.max(20, weekly * 2);
      slider.value = weekly;
      updateSlider();
    }
  }

  // Choices from the link
  if (linkPlace("destination")) {
    form.elements.destination.value = linkPlace("destination");
  }
  form.elements.days.value = linkNumber("days", minDays, maxDays) || 7;
  form.elements.style.value = linkStyle() || "standard";
  form.elements.date.min = inputDate(today() + day);
  form.elements.date.value = inputDate(today() + 26 * 7 * day);      // half a year from now

  form.addEventListener("input", update);
  form.addEventListener("submit", function (event) {
    event.preventDefault();
  });
  slider.addEventListener("input", updateSlider);
  update();
  showTool();
});
