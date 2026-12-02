// Light / dark mode toggle for all RoamLo pages

// 1. Pick the starting theme: the saved choice, or the device setting
var savedTheme = localStorage.getItem("roamlo-theme");
var deviceIsDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
var startTheme = savedTheme || (deviceIsDark ? "dark" : "light");

// 2. Apply it right away so the page doesn't flash white first
document.documentElement.setAttribute("data-theme", startTheme);

// 3. On phones the page links slide sideways, so start at the page you are on
document.addEventListener("DOMContentLoaded", function () {
  var current = document.querySelector(".home-links [aria-current='page']");
  if (current) {
    var row = current.parentElement;
    row.scrollLeft = current.getBoundingClientRect().left - row.getBoundingClientRect().left - 60;
  }
});

// 4. Phones get a Menu button. Without JavaScript the page links simply slide sideways instead.
document.addEventListener("DOMContentLoaded", function () {
  var nav = document.querySelector(".home-top");
  if (!nav) {
    return;
  }
  var page = document.documentElement;
  var narrow = window.matchMedia("(max-width: 900px)");
  var button = document.createElement("button");
  button.type = "button";
  button.className = "menu-toggle";
  button.setAttribute("aria-expanded", "false");
  button.innerHTML = '<span class="menu-icon" aria-hidden="true"></span><span class="menu-text">Menu</span>';      // fixed text, nothing from a visitor
  nav.id = nav.id || "main-menu";
  button.setAttribute("aria-controls", nav.id);
  var name = nav.querySelector(".home-name");
  nav.insertBefore(button, name ? name.nextSibling : nav.firstChild);
  page.classList.add("has-menu");

  function setOpen(isOpen) {
    page.classList.toggle("menu-open", isOpen);
    nav.classList.toggle("is-open", isOpen);
    button.setAttribute("aria-expanded", isOpen ? "true" : "false");
    button.querySelector(".menu-text").textContent = isOpen ? "Close" : "Menu";
  }

  button.addEventListener("click", function () {
    var isOpen = !nav.classList.contains("is-open");
    setOpen(isOpen);
    if (isOpen) {
      nav.querySelector(".home-links a").focus();
    }
  });

  // Escape closes it and puts the keyboard back on the button
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && nav.classList.contains("is-open")) {
      setOpen(false);
      button.focus();
    }
  });

  // Tab and Shift+Tab go around inside the open menu instead of behind it
  nav.addEventListener("keydown", function (event) {
    if (event.key !== "Tab" || !nav.classList.contains("is-open")) {
      return;
    }
    var stops = Array.from(nav.querySelectorAll("a, button")).filter(function (stop) {
      return stop.getClientRects().length > 0;
    });
    var first = stops[0];
    var last = stops[stops.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  // Turning a tablet sideways can make the screen wide, and wide screens have no menu
  narrow.addEventListener("change", function () {
    if (!narrow.matches) {
      setOpen(false);
    }
  });

  // The Back button can show a saved copy of the page with the menu still open
  window.addEventListener("pageshow", function () {
    setOpen(false);
  });
});

// 5. When the page has loaded, make the button work
document.addEventListener("DOMContentLoaded", function () {
  var button = document.querySelector(".theme-toggle");

  // Button text always says what clicking will do
  function updateButton(theme) {
    button.textContent = theme === "dark" ? "Light mode" : "Dark mode";
  }

  updateButton(startTheme);

  button.addEventListener("click", function () {
    var current = document.documentElement.getAttribute("data-theme");
    var next = current === "dark" ? "light" : "dark";

    localStorage.setItem("roamlo-theme", next);   // remember for next visit

    function change() {
      document.documentElement.setAttribute("data-theme", next);
      updateButton(next);
    }

    // Older browsers, and people who ask for less motion, get the new theme right away
    if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      change();
      return;
    }

    // Everyone else sees it open as a circle from the button (the circle is in style.css)
    var box = button.getBoundingClientRect();
    var page = document.documentElement;
    page.style.setProperty("--theme-x", box.left + box.width / 2 + "px");
    page.style.setProperty("--theme-y", box.top + box.height / 2 + "px");
    page.classList.add("is-changing-theme");
    document.startViewTransition(change).finished.finally(function () {
      page.classList.remove("is-changing-theme");
    });
  });
});