// When to go page: the weather and the crowds for each month (the numbers are in climate.js)

document.addEventListener("DOMContentLoaded", function () {
  var form = document.querySelector(".when-form");
  var strip = document.querySelector(".when-months");
  var detail = document.querySelector(".when-detail");
  var ranking = document.querySelector(".when-ranking");
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var month = (linkNumber("month", 1, 12) || new Date().getMonth() + 1) - 1;
  var coldest = -18;      // the bottom of the temperature scale, in Celsius
  var hottest = 44;       // the top

  function degrees(celsius) {
    return form.elements.unit.value === "c" ? celsius + "°C" : Math.round(celsius * 9 / 5 + 32) + "°F";
  }

  // "Busy", "Quiet" or "" for in between
  function crowd(key, index) {
    return climate[key].busy.includes(index + 1) ? "Busy" : climate[key].quiet.includes(index + 1) ? "Quiet" : "";
  }

  // Higher is nicer: near 24 degrees (75 Fahrenheit), few wet days, not too crowded
  function score(key, index) {
    return -Math.abs(climate[key].high[index] - 24) - climate[key].rain[index] * 0.8 - (crowd(key, index) === "Busy" ? 3 : 0);
  }

  // Twelve buttons, one for each month
  var buttons = monthNames.map(function (name, index) {
    var button = make("button", "when-month");
    var track = make("span", "when-track");
    button.type = "button";
    track.append(make("span", "when-range"), make("span", "when-high"), make("span", "when-low"));
    button.append(make("span", "when-name", name.slice(0, 3)), track, make("span", "when-crowd"), make("span", "sr-only"));
    button.addEventListener("click", function () {
      month = index;
      update();
    });
    strip.appendChild(button);
    return button;
  });

  function showMonths(key) {
    var place = climate[key];
    buttons.forEach(function (button, index) {
      var words = crowd(key, index);
      button.style.setProperty("--low", (place.low[index] - coldest) / (hottest - coldest));
      button.style.setProperty("--high", (place.high[index] - coldest) / (hottest - coldest));
      button.querySelector(".when-high").textContent = degrees(place.high[index]);
      button.querySelector(".when-low").textContent = degrees(place.low[index]);
      button.querySelector(".when-crowd").textContent = words;
      button.classList.toggle("is-busy", words === "Busy");
      button.setAttribute("aria-pressed", index === month ? "true" : "false");
      button.querySelector(".sr-only").textContent = ", high then low, " + wetText(place.rain[index]);      // for screen readers
    });
  }

  function showDetail(key) {
    var place = climate[key];
    var crowdText = {
      Busy: " It is usually busy, so rooms can cost more.",
      Quiet: " It is usually quieter, and often cheaper."
    }[crowd(key, month)] || "";
    var best = 0;
    for (var index = 1; index < 12; index++) {
      best = score(key, index) > score(key, best) ? index : best;
    }

    detail.textContent = "";
    detail.append(make("h2", "", monthNames[month] + " in " + city(key)),
      make("p", "lead", "Days near " + degrees(place.high[month]) + ", nights near " + degrees(place.low[month]) + ", and about " + wetText(place.rain[month]) + "." + crowdText),
      make("p", "soft", best === month ? "No month scores better here." : monthNames[best] + " scores best here."),
      makeWarnings(key, month) || "",
      makeLinks([["Pack for it", "packing.html?destination=" + key + "&month=" + (month + 1)], ["See the budget", "budget.html?destination=" + key]]));
  }

  // The other way around: a month, and the places that are nice then
  function showRanking() {
    document.querySelector(".when-ranking-month").textContent = monthNames[month];
    ranking.textContent = "";
    Object.keys(destinations).sort(function (a, b) {
      return score(b, month) - score(a, month);
    }).slice(0, 8).forEach(function (key) {
      var item = make("li", "");
      var button = make("button", "when-place", city(key));
      button.type = "button";
      button.addEventListener("click", function () {
        form.elements.place.value = key;
        update();
        strip.scrollIntoView({ block: "center", behavior: calm.matches ? "auto" : "smooth" });
        buttons[month].focus({ preventScroll: true });
      });
      item.append(button, make("span", "soft", degrees(climate[key].high[month]) + ", " + wetText(climate[key].rain[month])),
        make("span", "when-price", dollars(calculateBudget(key, "standard", 1).dailyUsd) + " a day"));
      ranking.appendChild(item);
    });
  }

  function update() {
    var key = form.elements.place.value;
    showMonths(key);
    showDetail(key);
    showRanking();
  }

  if (linkPlace("destination")) {
    form.elements.place.value = linkPlace("destination");
  }
  form.elements.unit.value = readSaved("roamlo-unit") === "c" ? "c" : "f";
  form.addEventListener("input", function () {
    writeSaved("roamlo-unit", form.elements.unit.value);      // remember Fahrenheit or Celsius
    update();
  });
  form.addEventListener("submit", function (event) {
    event.preventDefault();
  });
  update();
  showTool();
});
