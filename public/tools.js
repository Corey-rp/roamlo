// Small helpers shared by the calculator, Compare, Surprise me, When to go, Savings goal and Packing list pages

var monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// "Tokyo, Japan" to "Tokyo"
function city(key) {
  return destinations[key].name.split(",")[0];
}

// 1234 to "$1,234"
function dollars(amount) {
  return formatMoney("$", amount);
}

// "1 day" or "7 days"
function dayText(days) {
  return days + (days === 1 ? " day" : " days");
}

// "1 wet day" or "7 wet days"
function wetText(days) {
  return days + (days === 1 ? " wet day" : " wet days");
}

// 24 to "75°F (24°C)"
function bothDegrees(celsius) {
  return Math.round(celsius * 9 / 5 + 32) + "°F (" + celsius + "°C)";
}

// Weather to know about for a place in a month (0 is January): its known seasons, plus very hot, cold or wet averages
function weatherWarnings(key, month) {
  var weather = climate[key];
  var notes = weather.warnings.filter(function (warning) {
    return warning.months.includes(month + 1);
  }).map(function (warning) {
    return warning.note;
  });
  var known = notes.join(" ").toLowerCase();
  if (weather.high[month] >= 35 && !/hot|heat/.test(known)) {
    notes.push("Very hot, with days near " + bothDegrees(weather.high[month]));
  }
  if (weather.low[month] <= -5 && !/cold|freez/.test(known)) {
    notes.push("Freezing nights, near " + bothDegrees(weather.low[month]));
  }
  if (weather.rain[month] >= 18 && !/rain|wet|storm|monsoon/.test(known)) {
    notes.push("Rain on about " + weather.rain[month] + " days this month");
  }
  return notes;
}

// A "heads up" box with a warning sign, or null when there is nothing to say
function makeWarnings(key, month) {
  var notes = weatherWarnings(key, month);
  if (notes.length === 0) {
    return null;
  }
  var box = make("div", "tool-warning");
  var sign = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  sign.setAttribute("viewBox", "0 0 24 24");
  sign.setAttribute("aria-hidden", "true");
  path.setAttribute("d", "M12 3 2 21h20L12 3zm0 6v6m0 2.5v.5");
  sign.appendChild(path);
  var list = make("ul", "");
  notes.forEach(function (note) {
    list.appendChild(make("li", "", note));
  });
  box.append(sign, make("p", "tool-warning-title", "Heads up for " + monthNames[month]), list,
    make("p", "tool-warning-note", "These are usual patterns, not a forecast. Check the weather before you book."));
  return box;
}

// Rolls a number to its new value, for example "$1,256" to "$1,358", keeping the $ and commas.
// Text that is not a number, people who ask for less motion, and hidden tabs get the new text straight away.
// data-final always holds the real value, and screen readers hear only the final number (aria-busy).
function rollTo(element, text) {
  function parse(value) {
    var match = /^([^\d]*)([\d,]+(?:\.\d+)?)([^\d]*)$/.exec(value);
    return match && { before: match[1], number: Number(match[2].replace(/,/g, "")), decimals: (match[2].split(".")[1] || "").length, after: match[3] };
  }
  var from = parse(element.dataset.final || element.textContent);
  var to = parse(text);
  cancelAnimationFrame(element.rollFrame);
  element.dataset.final = text;
  var isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!from || !to || from.before !== to.before || from.after !== to.after || from.number === to.number || isCalm || document.hidden) {
    element.textContent = text;
    element.classList.remove("is-rolling");
    return;
  }

  var live = element.closest("[aria-live]");
  var start = performance.now();
  var length = 450;      // milliseconds
  if (live) {
    live.setAttribute("aria-busy", "true");
  }
  element.classList.add("is-rolling");
  function step(now) {
    var part = Math.min(1, (now - start) / length);
    var eased = 1 - Math.pow(1 - part, 3);      // fast at first, gentle at the end
    var value = from.number + (to.number - from.number) * eased;
    element.textContent = part < 1
      ? to.before + value.toLocaleString("en-US", { minimumFractionDigits: to.decimals, maximumFractionDigits: to.decimals }) + to.after
      : text;
    if (part < 1) {
      element.rollFrame = requestAnimationFrame(step);
    } else {
      element.classList.remove("is-rolling");
      if (live) {
        live.removeAttribute("aria-busy");
      }
    }
  }
  element.rollFrame = requestAnimationFrame(step);
}

// Makes one element with text. Text is always set safely, never as HTML.
function make(tag, className, text) {
  var element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

// A row of links to the other pages: [[text, address], ...]. The first one is the main button.
function makeLinks(parts) {
  var row = make("p", "tool-links");
  parts.forEach(function (part, index) {
    var link = make("a", index === 0 ? "primary-button" : "", part[0]);
    link.href = part[1];
    row.appendChild(link);
  });
  return row;
}

// Fills a list with every place, grouped by region and sorted A to Z
function fillPlaces(select, chosen) {
  var keys = Object.keys(destinations);
  var regions = Array.from(new Set(keys.map(function (key) {
    return destinations[key].region;
  }))).sort();

  regions.forEach(function (region) {
    var group = document.createElement("optgroup");
    group.label = region;
    keys.filter(function (key) {
      return destinations[key].region === region;
    }).sort(function (a, b) {
      return destinations[a].name.localeCompare(destinations[b].name);
    }).forEach(function (key) {
      group.appendChild(new Option(destinations[key].name, key, key === chosen, key === chosen));
    });
    select.appendChild(group);
  });
}

// Fills a list with the twelve months (0 is January)
function fillMonths(select, chosen) {
  monthNames.forEach(function (name, index) {
    select.appendChild(new Option(name, index, index === chosen, index === chosen));
  });
}

// Reads a place, number or style from the page's link. Anything that is not on our lists is ignored.
var linkChoices = new URLSearchParams(location.search);

function linkPlace(name) {
  var key = linkChoices.get(name);
  return key !== null && Object.hasOwn(destinations, key) ? key : "";
}

function linkNumber(name, min, max) {
  var text = linkChoices.get(name);
  return text !== null && /^\d{1,2}$/.test(text) && Number(text) >= min && Number(text) <= max ? Number(text) : 0;
}

function linkStyle() {
  var key = linkChoices.get("style");
  return key !== null && Object.hasOwn(styles, key) ? key : "";
}

// Remembering things in the browser can fail (for example in a private window), so pages work without it
function readSaved(name) {
  try {
    return localStorage.getItem(name);
  } catch (err) {
    return null;
  }
}

function writeSaved(name, text) {
  try {
    localStorage.setItem(name, text);
  } catch (err) {
    // Not remembered, but the page still works
  }
}

// A whole number from a box, or NaN when it is not allowed
function readWhole(input, min, max) {
  var value = Number(input.value);
  var isValid = input.value.trim() !== "" && Number.isInteger(value) && value >= min && value <= max;
  input.setAttribute("aria-invalid", isValid ? "false" : "true");
  return isValid ? value : NaN;
}

// Every page starts with its tool hidden, so nobody sees controls that do nothing
function showTool() {
  document.querySelector(".tool").hidden = false;
}

// Every <select data-places="tokyo"> gets the list, with that place chosen
document.addEventListener("DOMContentLoaded", function () {
  document.querySelectorAll("select[data-places]").forEach(function (select) {
    fillPlaces(select, select.dataset.places);
  });
});
