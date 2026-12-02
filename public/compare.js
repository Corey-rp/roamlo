// Compare page: two or three trips side by side (the costs and math are in budgetMath.js)

document.addEventListener("DOMContentLoaded", function () {
  var form = document.querySelector(".compare-form");
  var results = document.querySelector(".compare-results");
  var problem = document.querySelector(".compare-problem");
  var totals = document.querySelector(".compare-totals");
  var bars = document.querySelector(".compare-bars");
  var fields = ["a", "b", "c"];

  // One big total for each place
  function showTotals(trips) {
    // Remember the old totals, so each one can roll to its new value
    var before = {};
    totals.querySelectorAll("li").forEach(function (item) {
      before[item.dataset.place] = item.querySelector(".compare-total").dataset.final;
    });
    totals.textContent = "";
    trips.forEach(function (trip) {
      var item = make("li", "");
      item.dataset.place = trip.key;
      var link = make("a", "compare-city", city(trip.key));
      link.href = "budget.html?destination=" + trip.key + "&days=" + trip.days + "&style=" + trip.style;
      var total = make("p", "compare-total", before[trip.key] || dollars(trip.budget.tripUsd));
      total.dataset.final = total.textContent;
      rollTo(total, dollars(trip.budget.tripUsd));
      item.append(link, total,
        make("p", "soft", dollars(trip.budget.dailyUsd) + " a day, or " + formatMoney(destinations[trip.key].symbol, trip.budget.dailyLocal)));
      totals.appendChild(item);
    });
  }

  // One group for each category, with one bar for each place. All bars use the same scale.
  function showBars(trips) {
    var biggest = 1;
    trips.forEach(function (trip) {
      trip.budget.rows.forEach(function (row) {
        biggest = Math.max(biggest, row.tripUsd);
      });
    });

    bars.textContent = "";
    categories.forEach(function (category, index) {
      var costs = trips.map(function (trip) {
        return trip.budget.rows[index].tripUsd;
      });
      var lowest = Math.min.apply(null, costs);
      var highest = Math.max.apply(null, costs);
      var group = make("section", "compare-group");
      var list = make("ul", "");
      group.append(make("h3", "", category.label), list);

      trips.forEach(function (trip, place) {
        var item = make("li", "");
        var bar = make("span", "compare-bar");
        var isLowest = costs[place] === lowest && lowest !== highest;
        bar.setAttribute("aria-hidden", "true");
        bar.style.setProperty("--size", costs[place] / biggest);
        item.classList.toggle("is-lowest", isLowest);
        item.append(make("span", "compare-name", city(trip.key)), bar,
          make("span", "compare-cost", dollars(costs[place]) + (isLowest ? ", lowest" : "")));
        list.appendChild(item);
      });
      bars.appendChild(group);
    });
  }

  // "Hanoi costs $1,200 less than London. The biggest gap is lodging."
  function headlineFor(trips) {
    var low = trips[0];
    var high = trips[trips.length - 1];
    var gap = high.budget.tripUsd - low.budget.tripUsd;
    if (gap === 0) {
      return "These trips cost the same.";
    }
    var most = { label: "", gap: -Infinity };
    categories.forEach(function (category, index) {
      var difference = high.budget.rows[index].tripUsd - low.budget.rows[index].tripUsd;
      if (difference > most.gap) {
        most = { label: category.label.toLowerCase(), gap: difference };
      }
    });
    return city(low.key) + " costs " + dollars(gap) + " less than " + city(high.key) + ". The biggest gap is " + most.label + ".";
  }

  function update() {
    var days = Number(form.elements.days.value);
    var style = form.elements.style.value;
    var keys = fields.map(function (name) {
      return form.elements[name].value;
    }).filter(Boolean);
    var hasRepeat = new Set(keys).size !== keys.length;

    document.querySelector(".compare-days").textContent = dayText(days);
    form.elements.days.setAttribute("aria-valuetext", dayText(days));
    results.hidden = hasRepeat;
    problem.textContent = hasRepeat ? "Pick a different place in each list." : "";

    // Keep the choices in the link, so it can be saved or sent to a friend
    history.replaceState(null, "", "compare.html?" + new URLSearchParams({
      a: form.elements.a.value, b: form.elements.b.value, c: form.elements.c.value, days: days, style: style
    }));
    if (hasRepeat) {
      return;
    }

    // Cheapest first
    var trips = keys.map(function (key) {
      return { key: key, days: days, style: style, budget: calculateBudget(key, style, days) };
    }).sort(function (one, two) {
      return one.budget.tripUsd - two.budget.tripUsd;
    });
    document.querySelector(".compare-headline").textContent = headlineFor(trips);
    showTotals(trips);
    showBars(trips);
  }

  // Choices from the link
  fields.forEach(function (name) {
    if (linkPlace(name)) {
      form.elements[name].value = linkPlace(name);
    }
  });
  if (linkChoices.get("c") === "") {
    form.elements.c.value = "";
  }
  form.elements.days.value = linkNumber("days", minDays, 30) || 7;
  form.elements.style.value = linkStyle() || "standard";

  form.addEventListener("input", update);
  form.addEventListener("submit", function (event) {
    event.preventDefault();
  });
  update();
  showTool();
});
