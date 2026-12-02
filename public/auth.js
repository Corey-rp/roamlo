// The moving parts of the login, register and message pages.
// The forms work the same without this file, and server.js checks everything again.

document.addEventListener("DOMContentLoaded", function () {
  var scene = document.querySelector(".auth-scene");
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var hasMouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  // ===== Scene =====
  // The layers move a little with the mouse, like on Home
  var isWaiting = false;
  if (hasMouse) {
    document.addEventListener("pointermove", function (event) {
      if (isWaiting || calm.matches) {
        return;
      }
      isWaiting = true;      // many events can happen between two frames, so only draw once per frame
      requestAnimationFrame(function () {
        isWaiting = false;
        scene.style.setProperty("--mouse-x", (event.clientX / innerWidth * 2 - 1).toFixed(3));
        scene.style.setProperty("--mouse-y", (event.clientY / innerHeight * 2 - 1).toFixed(3));
      });
    });
  }

  // ===== Ticket =====
  var form = document.querySelector(".auth-panel form");
  if (!form) {
    return;      // message pages have no form
  }
  var boxes = Array.from(form.querySelectorAll("input"));
  var username = form.elements.username;
  var password = form.elements.password;
  var stub = document.querySelector(".auth-stub");
  var stubName = document.querySelector(".stub-name");
  var emptyName = stubName.textContent;
  var counter = document.querySelector(".auth-count");

  // The name is copied as plain text. The password never is.
  function update() {
    var filled = boxes.filter(function (box) {
      return box.value !== "" && box.validity.valid;
    }).length;
    stubName.textContent = username.value.trim() || emptyName;
    stub.style.setProperty("--filled", filled / boxes.length);

    // Register only: count the characters
    if (counter) {
      var length = Array.from(password.value).length;      // counts an emoji as one
      var text = length === 0 ? "" : length < password.minLength ? length + " of " + password.minLength + " characters" : "Long enough";
      if (counter.textContent !== text) {
        counter.textContent = text;
      }
    }
  }
  form.addEventListener("input", update);
  addEventListener("pageshow", update);      // the browser may have filled the boxes in by itself
  update();

  // ===== Show password =====
  var show = document.querySelector(".auth-show");
  show.hidden = false;
  show.setAttribute("aria-label", "Show password");

  function setShown(isShown) {
    password.type = isShown ? "text" : "password";
    show.textContent = isShown ? "Hide" : "Show";
    show.setAttribute("aria-label", isShown ? "Hide password" : "Show password");
  }
  show.addEventListener("click", function () {
    setShown(password.type === "password");
    password.focus();
  });

  // Hidden again before sending, so the browser never remembers it as ordinary text
  form.addEventListener("submit", function () {
    setShown(false);
  });
});
