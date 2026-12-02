// Packing list page: builds a list from the place, the month and the trip length.
// Ticks and added things are kept in this browser only, so they never leave this computer.

document.addEventListener("DOMContentLoaded", function () {
  var form = document.querySelector(".packing-form");
  var groupsBox = document.querySelector(".packing-groups");
  var addForm = document.querySelector(".packing-add");
  var zipper = document.querySelector(".zipper");
  var maxAdded = 40;
  var saved = readList();

  // Reads what was saved, and ignores anything that is not what we expect
  function readList() {
    var list = { ticked: [], added: [] };
    try {
      var value = JSON.parse(readSaved("roamlo-packing")) || {};
      ["ticked", "added"].forEach(function (name) {
        if (Array.isArray(value[name])) {
          list[name] = value[name].filter(function (text) {
            return typeof text === "string" && text.length <= 80;
          }).slice(0, name === "added" ? maxAdded : 200);
        }
      });
    } catch (err) {
      // Start with an empty list
    }
    return list;
  }

  function save() {
    writeSaved("roamlo-packing", JSON.stringify(saved));
  }

  function without(list, text) {
    return list.filter(function (other) {
      return other !== text;
    });
  }

  // The list: each group has a name and things to pack
  function buildGroups(key, month, days) {
    var high = climate[key].high[month];
    var low = climate[key].low[month];
    var wet = climate[key].rain[month];
    var sets = Math.min(days, form.elements.laundry.checked ? 5 : 10);      // nobody packs 60 shirts
    var clothes = [["Underwear", sets + 1], ["Pairs of socks", sets + 1]];
    var extras = [["Day bag", 1], ["Reusable water bottle", 1]];

    if (high >= 22) {
      clothes.push(["T-shirts or light tops", sets], ["Shorts or light bottoms", Math.ceil(sets / 2)]);
      extras.push(["Sunscreen", 1], ["Sunglasses", 1], ["Sun hat", 1]);
    } else {
      clothes.push(["Shirts or tops", sets], ["Trousers or jeans", Math.ceil(sets / 3)]);
    }
    if (low < 16) {
      clothes.push(["Sweater or fleece", low < 6 ? 2 : 1]);
    }
    if (low < 10) {
      clothes.push([low < 2 ? "Warm winter coat" : "Jacket", 1]);
    }
    if (low < 4) {
      clothes.push(["Thermal layers", 2], ["Gloves, scarf and hat", 1]);
    }
    clothes.push(["Sleepwear", 1], ["Comfortable walking shoes", 1]);
    if (wet >= 6) {
      extras.push(["Light rain jacket", 1], ["Small umbrella", 1]);
    }
    if (high >= 26 && wet >= 8) {
      extras.push(["Insect repellent", 1]);
    }

    var groups = [
      ["Papers and money", [["Passport", 1], ["Visa or entry papers, if needed", 1], ["Travel insurance details", 1], ["Bank card and a spare", 1],
        [destinations[key].currency === "USD" ? "Some cash in U.S. dollars" : "A little cash in " + destinations[key].currency, 1]]],
      ["Bathroom", [["Toothbrush and toothpaste", 1], ["Deodorant", 1], ["Shampoo and soap", 1], ["Medicine you take", 1], ["Bandages and painkillers", 1]]],
      ["Clothes", clothes],
      ["For the weather", extras],
      ["Electronics", [["Phone and charger", 1], ["Power adapter (check the plug type)", 1], ["Power bank", 1], ["Headphones", 1]]]
    ];
    if (form.elements.beach.checked) {
      groups.push(["Beach", [["Swimwear", 2], ["Quick-dry towel", 1], ["Sandals", 1]]]);
    }
    if (form.elements.hike.checked) {
      groups.push(["Hiking", [["Hiking shoes", 1], ["Hiking socks", 2], ["First aid kit", 1], ["Snacks", 1]]]);
    }
    if (form.elements.dinner.checked) {
      groups.push(["Nice evenings", [["Smart outfit", 1], ["Dress shoes", 1]]]);
    }
    if (saved.added.length) {
      groups.push(["Added by you", saved.added.map(function (text) {
        return [text, 1];
      })]);
    }
    return groups;
  }

  // The zipper closes as things are ticked
  function updateProgress() {
    var boxes = Array.from(groupsBox.querySelectorAll("input"));
    var done = boxes.filter(function (box) {
      return box.checked;
    }).length;
    document.querySelector(".packing-count").textContent = done === boxes.length ? "All " + done + " packed. Have a good trip!" : done + " of " + boxes.length + " packed";
    zipper.style.setProperty("--closed", done / boxes.length);
    tiltZipper();
  }

  // Tips the open sides so their ends are about 18 pixels apart, whether the open part is long or short
  function tiltZipper() {
    var closed = Number(zipper.style.getPropertyValue("--closed")) || 0;
    var openLength = Math.max(1, (1 - closed) * (zipper.clientWidth - 48));
    var degrees = Math.min(30, Math.atan2(18, openLength) * 180 / Math.PI);
    zipper.style.setProperty("--tilt", degrees.toFixed(2) + "deg");
  }
  new ResizeObserver(tiltZipper).observe(zipper);      // again when it gets its real width, and when the window changes

  function makeRow(groupName, thing) {
    var id = groupName + ": " + thing[0];
    var item = make("li", "");
    var label = make("label", "");
    var box = document.createElement("input");
    box.type = "checkbox";
    box.autocomplete = "off";
    box.checked = saved.ticked.includes(id);
    box.addEventListener("change", function () {
      saved.ticked = without(saved.ticked, id);
      if (box.checked) {
        saved.ticked.push(id);
      }
      save();
      updateProgress();
    });
    label.append(box, make("span", "packing-name", thing[0]));
    if (thing[1] > 1) {
      label.appendChild(make("span", "packing-many", "× " + thing[1]));
    }
    item.appendChild(label);

    // Things people added can be taken off again
    if (groupName === "Added by you") {
      var remove = make("button", "packing-remove", "Remove");
      remove.type = "button";
      remove.setAttribute("aria-label", "Remove " + thing[0]);
      remove.addEventListener("click", function () {
        saved.added = without(saved.added, thing[0]);
        saved.ticked = without(saved.ticked, id);
        save();
        update();
        addForm.elements.thing.focus();
      });
      item.appendChild(remove);
    }
    return item;
  }

  function update() {
    var key = form.elements.destination.value;
    var month = Number(form.elements.month.value);
    var days = readWhole(form.elements.days, minDays, maxDays);
    document.querySelector(".packing-problem").textContent = isNaN(days) ? "Enter a whole number of days from " + minDays + " to " + maxDays + "." : "";
    if (isNaN(days)) {
      return;
    }
    document.querySelector(".packing-weather").textContent = city(key) + " in " + monthNames[month] + ": days near " + bothDegrees(climate[key].high[month]) +
      ", nights near " + bothDegrees(climate[key].low[month]) + ", about " + wetText(climate[key].rain[month]) + ".";

    groupsBox.textContent = "";
    buildGroups(key, month, days).forEach(function (group) {
      var section = make("section", "packing-group");
      var list = make("ul", "");
      group[1].forEach(function (thing) {
        list.appendChild(makeRow(group[0], thing));
      });
      section.append(make("h3", "", group[0]), list);
      groupsBox.appendChild(section);
    });
    updateProgress();
  }

  addForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = addForm.elements.thing.value.trim().slice(0, 40);
    if (text && !saved.added.includes(text) && saved.added.length < maxAdded) {
      saved.added.push(text);
      save();
      update();
    }
    addForm.elements.thing.value = "";
  });

  document.querySelector(".packing-clear").addEventListener("click", function () {
    saved.ticked = [];
    save();
    update();
  });
  document.querySelector(".packing-print").addEventListener("click", function () {
    window.print();
  });

  fillMonths(form.elements.month, (linkNumber("month", 1, 12) || new Date().getMonth() + 1) - 1);
  if (linkPlace("destination")) {
    form.elements.destination.value = linkPlace("destination");
  }
  form.elements.days.value = linkNumber("days", minDays, maxDays) || 7;
  form.addEventListener("input", update);
  form.addEventListener("submit", function (event) {
    event.preventDefault();
  });
  update();
  showTool();
});
