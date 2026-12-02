// Surprise me page: picks a place that fits the budget and shows it on split flaps

document.addEventListener("DOMContentLoaded", function () {
  var form = document.querySelector(".surprise-form");
  var flapRow = document.querySelector(".surprise-flaps");
  var route = document.querySelector(".surprise-route");
  var answer = document.querySelector(".surprise-answer");
  var button = document.querySelector(".surprise-go");
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  var photos = ["tokyo", "seoul", "marrakech", "capetown"];      // pictures we have
  var lastPick = "";
  var turn = 0;

  // As many flaps as the longest city name
  var size = Math.max.apply(null, Object.keys(destinations).map(function (key) {
    return city(key).length;
  }));
  var flaps = [];
  for (var i = 0; i < size; i++) {
    flaps.push(flapRow.appendChild(make("span", "tool-flap", "")));
  }

  // Turns the flaps to a word, one after another. A newer word always replaces an older one.
  function showWord(word, done) {
    var thisTurn = ++turn;
    var text = word.toUpperCase().padStart(Math.floor((size + word.length) / 2)).padEnd(size);
    var lastStep = 10 + size * 2;
    var step = 0;

    function draw() {
      flaps.forEach(function (flap, index) {
        var isSet = calm.matches || step >= 10 + index * 2;
        var letter = isSet ? text[index].trim() : letters[Math.floor(Math.random() * letters.length)];
        flap.textContent = letter;
        flap.classList.toggle("is-turning", !isSet && step % 2 === 1);      // a tiny jump, like a real board
      });
    }

    draw();
    if (calm.matches) {
      done();
      return;
    }
    var timer = setInterval(function () {
      if (thisTurn !== turn) {
        clearInterval(timer);
        return;
      }
      step += 1;
      draw();
      if (step >= lastStep) {
        clearInterval(timer);
        done();
      }
    }, 50);
  }

  // Warm, mild or cool days in the chosen month
  function weatherFits(key, month, wish) {
    var high = climate[key].high[month];
    return wish === "any" || (wish === "warm" && high >= 24) || (wish === "mild" && high >= 14 && high < 24) || (wish === "cool" && high < 14);
  }

  function update() {
    ["budget", "days"].forEach(function (name) {
      var value = Number(form.elements[name].value);
      var text = name === "budget" ? dollars(value) : dayText(value);
      form.querySelector(".surprise-" + name).textContent = text;
      form.elements[name].setAttribute("aria-valuetext", text);
    });
  }

  // Why nothing fits, and what would
  function showNothing(trip) {
    var options = Object.keys(destinations).filter(function (key) {
      return weatherFits(key, trip.month, trip.wish);
    }).sort(function (a, b) {
      return calculateBudget(a, trip.style, 1).tripUsd - calculateBudget(b, trip.style, 1).tripUsd;
    });
    answer.textContent = "";
    answer.classList.remove("has-photo");
    answer.append(make("h2", "", "Nothing fits yet"), make("p", "lead", options.length
      ? "The cheapest match is " + city(options[0]) + " at " + dollars(calculateBudget(options[0], trip.style, trip.days).tripUsd) + ". Try a bigger budget or fewer days."
      : "No place has that weather in " + monthNames[trip.month] + ". Try another month."));
  }

  function showPick(key, trip, matches) {
    var cost = calculateBudget(key, trip.style, trip.days).tripUsd;
    var weather = climate[key];
    var text = make("div", "surprise-text");
    text.append(make("h2", "", destinations[key].name),
      make("p", "surprise-cost", dollars(cost)),
      make("p", "lead", dayText(trip.days) + " in " + styles[trip.style].name + " style, with " + dollars(trip.budget - cost) + " to spare. Flights are not included."),
      make("p", "soft", "Days near " + bothDegrees(weather.high[trip.month]) + " in " + monthNames[trip.month] + ", with about " + wetText(weather.rain[trip.month]) +
        ". Picked from " + matches + (matches === 1 ? " place that fits." : " places that fit.")),
      makeLinks([["See the budget", "budget.html?destination=" + key + "&days=" + trip.days + "&style=" + trip.style],
        ["Start saving", "savings.html?destination=" + key + "&days=" + trip.days + "&style=" + trip.style],
        ["Pack for it", "packing.html?destination=" + key + "&days=" + trip.days + "&month=" + (trip.month + 1)]]));
    var warnings = makeWarnings(key, trip.month);
    if (warnings) {
      text.insertBefore(warnings, text.lastChild);      // above the links
    }

    answer.textContent = "";
    answer.classList.toggle("has-photo", photos.includes(key));
    if (photos.includes(key)) {
      var photo = make("img", "");
      photo.src = "images/" + key + ".jpg";
      photo.srcset = "images/" + key + "-small.jpg 900w, images/" + key + ".jpg 1536w";
      photo.sizes = "(max-width: 1000px) 100vw, 55vw";
      photo.width = 1536;      // the space is kept while it loads
      photo.height = 1024;
      photo.alt = "";
      answer.appendChild(photo);
    }
    answer.appendChild(text);
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    // Copied now, so changing a slider while the flaps turn does not change the answer
    var trip = {
      budget: Number(form.elements.budget.value), days: Number(form.elements.days.value), style: form.elements.style.value,
      month: Number(form.elements.month.value), wish: form.elements.weather.value
    };
    var matches = Object.keys(destinations).filter(function (key) {
      return calculateBudget(key, trip.style, trip.days).tripUsd <= trip.budget && weatherFits(key, trip.month, trip.wish);
    });

    // Not the same place twice in a row
    var choices = matches.length > 1 ? matches.filter(function (key) {
      return key !== lastPick;
    }) : matches;
    var pick = choices[Math.floor(Math.random() * choices.length)] || "";
    lastPick = pick;

    route.classList.remove("is-flying");
    void route.getBoundingClientRect();      // lets the plane fly again
    route.classList.add("is-flying");
    button.textContent = "Pick again";
    answer.classList.add("is-waiting");

    showWord(pick ? city(pick) : "No match", function () {
      answer.hidden = false;
      answer.classList.remove("is-waiting");
      if (pick) {
        showPick(pick, trip, matches.length);
      } else {
        showNothing(trip);
      }
    });
  });

  fillMonths(form.elements.month, (new Date().getMonth() + 3) % 12);      // about three months from now
  form.addEventListener("input", update);
  update();
  showWord("Where to", function () {});
  showTool();
});
