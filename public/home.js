// The moving parts of the landing page: hero depth, budget finder, daily board and pictures.
// Prices come from budgetMath.js, so they always match the calculator.
// (The numbers typed in index.html are only a backup for when JavaScript is off.)

document.addEventListener("DOMContentLoaded", function () {
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var hasMouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  // Pictures we have. Places that are not here get a card without a picture.
  var photos = ["tokyo", "seoul", "marrakech", "capetown"];

  // "Tokyo, Japan" to "Tokyo"
  function city(key) {
    return destinations[key].name.split(",")[0];
  }

  function dollars(amount) {
    return formatMoney("$", amount);
  }

  // ===== Hero =====
  // Moves the layers a little with the mouse, and sinks the name behind the mountain while scrolling
  var hero = document.querySelector(".home-hero");
  var heroWaiting = false;
  var mouseX = 0;
  var mouseY = 0;

  // Many events can happen between two frames, so only draw once per frame
  function updateHero() {
    if (heroWaiting || calm.matches) {
      return;
    }
    heroWaiting = true;
    requestAnimationFrame(function () {
      heroWaiting = false;
      hero.style.setProperty("--mouse-x", mouseX.toFixed(3));
      hero.style.setProperty("--mouse-y", mouseY.toFixed(3));
      hero.style.setProperty("--scrolled", Math.min(scrollY / hero.offsetHeight, 1).toFixed(3));
    });
  }

  if (hasMouse) {
    hero.addEventListener("pointermove", function (event) {
      // From -1 (left or top) to 1 (right or bottom)
      mouseX = event.clientX / innerWidth * 2 - 1;
      mouseY = event.clientY / innerHeight * 2 - 1;
      updateHero();
    });
  }
  addEventListener("scroll", updateHero, { passive: true });
  updateHero();

  // ===== Budget finder =====
  var finder = document.querySelector(".finder-form");
  var list = document.querySelector(".finder-list");
  var rows = Array.from(list.querySelectorAll("a"));
  var summary = document.querySelector(".finder-summary");

  // Draw a plane on every flight path
  rows.forEach(function (row) {
    var svgName = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(svgName, "svg");
    var plane = document.createElementNS(svgName, "path");
    plane.setAttribute("d", "M21 16v-2l-8-5V3.500C13 2.700 12.300 2 11.500 2S10 2.700 10 3.500V9l-8 5v2l8-2.500V19l-2 1.500V22l3.500-1 3.500 1v-1.500L13 19v-5.500l8 2.500z");
    plane.setAttribute("transform", "translate(0 17) rotate(90) scale(1.4) translate(-12 -12)");
    svg.appendChild(plane);
    row.querySelector(".finder-route").appendChild(svg);
  });

  function updateFinder() {
    var budget = Number(finder.elements.budget.value);
    var days = Number(finder.elements.days.value);
    var style = finder.elements.style.value;
    var fits = 0;

    finder.querySelector(".finder-amount").textContent = dollars(budget);
    finder.querySelector(".finder-day-count").textContent = days;
    finder.elements.budget.setAttribute("aria-valuetext", dollars(budget));
    finder.elements.days.setAttribute("aria-valuetext", days + (days === 1 ? " day" : " days"));

    rows.forEach(function (row) {
      var key = row.dataset.place;
      var cost = calculateBudget(key, style, days).tripUsd;
      var left = budget - cost;

      fits += left >= 0 ? 1 : 0;
      row.classList.toggle("is-in", left >= 0);
      row.classList.toggle("is-short", left < 0);
      row.querySelector(".finder-route").style.setProperty("--paid", Math.min(budget / cost, 1).toFixed(3));
      row.querySelector(".finder-cost").textContent = left >= 0 ? dollars(cost) + ", fits" : dollars(-left) + " short";
      row.href = "budget.html?destination=" + key + "&days=" + days + "&style=" + style;
    });

    summary.textContent = dollars(budget) + " covers " + days + (days === 1 ? " day" : " days") + " in " +
      fits + " of " + rows.length + " places.";
  }

  // Cheapest place first
  function sortFinder() {
    var style = finder.elements.style.value;
    rows.sort(function (a, b) {
      return calculateBudget(a.dataset.place, style, 1).tripUsd - calculateBudget(b.dataset.place, style, 1).tripUsd;
    });
    rows.forEach(function (row) {
      list.appendChild(row.parentElement);
    });
  }

  finder.addEventListener("input", updateFinder);
  finder.addEventListener("change", sortFinder);
  finder.addEventListener("submit", function (event) {
    event.preventDefault();
  });
  sortFinder();
  updateFinder();
  finder.hidden = false;

  // Card that follows the mouse over the list
  if (hasMouse) {
    var card = document.querySelector(".finder-card");
    var cardPhoto = card.querySelector("img");
    var cardText = card.querySelector("p");

    rows.forEach(function (row) {
      var key = row.dataset.place;
      var place = destinations[key];

      row.addEventListener("pointerenter", function () {
        var day = calculateBudget(key, finder.elements.style.value, 1);
        cardPhoto.hidden = !photos.includes(key);
        if (!cardPhoto.hidden) {
          cardPhoto.src = "images/" + key + "-small.jpg";      // the card is small, so the small picture is enough
        }
        cardText.textContent = formatMoney(place.symbol, day.dailyLocal) + " a day, about " + dollars(day.dailyUsd);
        card.classList.add("is-on");
      });
      row.addEventListener("pointerleave", function () {
        card.classList.remove("is-on");
      });
      row.addEventListener("pointermove", function (event) {
        // Stay beside the mouse and inside the window
        var x = Math.min(event.clientX + 36, innerWidth - card.offsetWidth - 16);
        var y = Math.max(16, Math.min(event.clientY - card.offsetHeight - 24, innerHeight - card.offsetHeight - 16));
        card.style.transform = "translate(" + x + "px, " + y + "px)";
      });
    });
    addEventListener("scroll", function () {
      card.classList.remove("is-on");
    }, { passive: true });
  }

  // ===== The daily board =====
  var boardForm = document.querySelector(".board-form");
  var boardRows = Array.from(document.querySelectorAll(".board-table tbody tr"));
  var letters = "0123456789$.";
  var rates = null;       // live rates, once they arrive

  // Puts text into a row of flaps. Screen readers get the plain text instead of the flaps.
  function makeFlaps(cell, parts) {
    cell.textContent = "";
    var plain = document.createElement("span");
    plain.className = "sr-only";
    cell.appendChild(plain);

    parts.forEach(function (length) {
      var group = document.createElement("span");
      group.className = "flaps";
      group.setAttribute("aria-hidden", "true");
      for (var i = 0; i < length; i++) {
        var flap = document.createElement("span");
        flap.className = "flap";
        group.appendChild(flap);
      }
      cell.appendChild(group);
    });
  }

  // Turns the flaps to new text, a few random steps first. Newer text always replaces older turning.
  function setFlaps(cell, text, plainText) {
    var flaps = Array.from(cell.querySelectorAll(".flap"));
    cell.querySelector(".sr-only").textContent = plainText;

    flaps.forEach(function (flap, index) {
      var goal = text[index] === " " ? "" : text[index];
      clearInterval(flap.timer);
      if (flap.textContent === goal) {
        return;
      }
      if (calm.matches) {
        flap.textContent = goal;
        return;
      }
      var steps = 3 + index;
      flap.timer = setInterval(function () {
        steps -= 1;
        flap.textContent = steps > 0 ? letters[Math.floor(Math.random() * letters.length)] : goal;
        flap.classList.remove("is-turning");
        void flap.offsetWidth;      // lets the same animation start again
        flap.classList.add("is-turning");
        if (steps <= 0) {
          clearInterval(flap.timer);
        }
      }, 70);
    });
  }

  // A rate that always takes five places, for example "159.6", "1,331" or "0.915"
  function shortRate(rate) {
    var text = rate >= 1000 ? Math.round(rate).toLocaleString("en-US") : rate.toFixed(rate >= 100 ? 1 : rate >= 10 ? 2 : 3);
    return text.padStart(5);
  }

  function updateBoard() {
    boardRows.forEach(function (row) {
      var key = row.dataset.place;
      var place = destinations[key];
      var rate = shortRate(rates ? rates[place.currency] : place.perDollar);
      var day = dollars(calculateBudget(key, boardForm.elements.style.value, 1).dailyUsd);

      setFlaps(row.querySelector(".board-rate"), rate + place.currency, rate.trim() + " " + place.currency);
      setFlaps(row.querySelector(".board-day"), day.padStart(4), day);
    });
  }

  boardRows.forEach(function (row) {
    makeFlaps(row.querySelector(".board-rate"), [5, 3]);
    makeFlaps(row.querySelector(".board-day"), [4]);
  });
  boardForm.addEventListener("input", updateBoard);
  boardForm.addEventListener("submit", function (event) {
    event.preventDefault();
  });
  boardForm.hidden = false;

  // Start turning when the board comes into view
  var boardSeen = new IntersectionObserver(function (entries) {
    if (entries[0].isIntersecting) {
      boardSeen.disconnect();
      updateBoard();
    }
  }, { threshold: 0.2 });
  boardSeen.observe(document.querySelector(".board-table"));

  // Live exchange rates from our own server
  fetch("/rates")
    .then(function (response) {
      if (!response.ok) {
        throw new Error("Could not get the rates");
      }
      return response.json();
    })
    .then(function (answer) {
      if (!answer.live) {
        return;      // the sample rates stay
      }
      rates = answer.rates;

      // Where the rates came from. The link is built safely, without HTML.
      var link = document.createElement("a");
      var date = new Date(answer.date + "T00:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
      link.href = answer.sourceUrl;
      link.textContent = answer.source;
      document.querySelector(".board-note").replaceChildren(answer.label, link, ", " + date + ". Daily costs use fixed sample rates.");
      if (document.querySelector(".flap").textContent !== "") {
        updateBoard();      // the board was already showing the sample rates
      }
    })
    .catch(function () {
      // No live rates, so the sample rates stay
    });

  // ===== Pictures =====
  // The picture being pointed at (or reached by keyboard) opens, and the view shifts with the mouse
  var pictures = Array.from(document.querySelectorAll(".places-list li"));
  pictures.forEach(function (item) {
    function open() {
      pictures.forEach(function (other) {
        other.classList.toggle("is-open", other === item);
      });
    }
    item.addEventListener("focusin", open);
    if (hasMouse) {
      item.addEventListener("pointerenter", open);
      item.addEventListener("pointermove", function (event) {
        if (!calm.matches) {
          var box = item.getBoundingClientRect();
          item.style.setProperty("--look-x", ((event.clientX - box.left) / box.width * 2 - 1).toFixed(3));
        }
      });
    }
  });
});
