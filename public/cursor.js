// The little plane that follows the mouse, with a dashed trail behind it.
// It circles links and buttons, and lands when the mouse stops. The normal mouse pointer is always there too.
// It only runs on computers with a mouse, never for people who ask for less motion, and can be turned off
// with the button at the bottom of the page.

document.addEventListener("DOMContentLoaded", function () {
  var hasMouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!hasMouse || calm.matches) {
    return;
  }

  // Remembering the choice can fail (for example in a private window), so the plane works without it
  function readChoice() {
    try {
      return localStorage.getItem("roamlo-plane") !== "off";
    } catch (err) {
      return true;
    }
  }

  var isOn = readChoice();

  // ===== Canvas =====
  var canvas = document.createElement("canvas");
  canvas.className = "plane-canvas";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  var paint = canvas.getContext("2d");
  var planeShape = new Path2D("M21 16v-2l-8-5V3.500C13 2.700 12.300 2 11.500 2S10 2.700 10 3.500V9l-8 5v2l8-2.500V19l-2 1.500V22l3.500-1 3.500 1v-1.500L13 19v-5.500l8 2.500z");
  var colors = {};

  function fitCanvas() {
    var scale = Math.min(devicePixelRatio || 1, 2);      // sharp on high resolution screens
    canvas.width = innerWidth * scale;
    canvas.height = innerHeight * scale;
    paint.setTransform(scale, 0, 0, scale, 0, 0);
  }

  // The colors come from style.css and change with the theme
  function readColors() {
    var css = getComputedStyle(document.documentElement);
    colors = { plane: css.getPropertyValue("--plane").trim(), edge: css.getPropertyValue("--plane-edge").trim() };
  }

  // ===== Flying =====
  var mouse = null;                 // where the mouse is, null until it moves
  var plane = null;                 // { x, y, vx, vy, angle }
  var trail = [];                   // places the plane has been: { x, y, along, time }
  var rings = [];                   // circles from clicks: { x, y, time }
  var target = null;                // the link or button under the mouse
  var isTyping = false;             // the mouse is over a form box
  var visible = 0;                  // 0 is see-through, 1 is fully there
  var orbit = 0;                    // how far around its circle the plane is
  var frame = 0;                    // 0 means nothing is being drawn
  var lastTime = 0;
  var trailTime = 900;              // how long the trail lasts, in milliseconds

  // Adds a point every 4 pixels, so the dashes stay even at any speed
  function addToTrail(now) {
    var last = trail[trail.length - 1] || { x: plane.x, y: plane.y, along: 0 };
    var length = Math.hypot(plane.x - last.x, plane.y - last.y);
    var parts = Math.max(1, Math.min(60, Math.ceil(length / 4)));
    for (var i = 1; i <= parts; i++) {
      var part = i / parts;
      trail.push({ x: last.x + (plane.x - last.x) * part, y: last.y + (plane.y - last.y) * part, along: last.along + length * part, time: now });
    }
  }

  // Moves the plane one step. "steps" is 1 at 60 frames per second.
  function move(steps, now) {
    var goalX = mouse.x;
    var goalY = mouse.y;

    if (target) {
      // Circle the mouse
      orbit += 0.085 * steps;
      goalX += Math.cos(orbit) * 38;
      goalY += Math.sin(orbit) * 38;
    } else {
      // Stay a little behind the mouse
      var awayX = plane.x - mouse.x;
      var awayY = plane.y - mouse.y;
      var away = Math.hypot(awayX, awayY) || 1;
      goalX += awayX / away * 34;
      goalY += awayY / away * 34;
    }

    var pull = target ? 0.05 : 0.016;
    var slow = Math.pow(target ? 0.76 : 0.86, steps);
    plane.vx = (plane.vx + (goalX - plane.x) * pull * steps) * slow;
    plane.vy = (plane.vy + (goalY - plane.y) * pull * steps) * slow;
    plane.x += plane.vx * steps;
    plane.y += plane.vy * steps;

    // Turn the short way toward where it is going
    var speed = Math.hypot(plane.vx, plane.vy);
    if (speed > 0.25) {
      var turn = Math.atan2(plane.vy, plane.vx) - plane.angle;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      plane.angle += turn * Math.min(1, 0.22 * steps);
      if (!isTyping) {
        addToTrail(now);
      }
    }
    while (trail.length && now - trail[0].time > trailTime) {
      trail.shift();
    }
    visible += ((isTyping ? 0 : 1) - visible) * Math.min(1, 0.15 * steps);
    return speed;
  }

  function draw(now) {
    paint.clearRect(0, 0, innerWidth, innerHeight);

    // Dashed trail: draw 7 pixels, skip 7 pixels, fading toward the old end
    paint.lineCap = "round";
    for (var i = 1; i < trail.length; i++) {
      var a = trail[i - 1];
      var b = trail[i];
      if (b.along % 15 < 8) {
        paint.globalAlpha = visible * Math.max(0, 1 - (now - b.time) / trailTime);
        paint.beginPath();
        paint.moveTo(a.x, a.y);
        paint.lineTo(b.x, b.y);
        paint.strokeStyle = colors.plane;
        paint.lineWidth = 2.5;
        paint.stroke();
      }
    }

    // Click circles
    rings = rings.filter(function (ring) {
      return now - ring.time < 500;
    });
    rings.forEach(function (ring) {
      var part = (now - ring.time) / 500;
      paint.globalAlpha = 1 - part;
      paint.beginPath();
      paint.arc(ring.x, ring.y, 8 + part * 34, 0, Math.PI * 2);
      paint.strokeStyle = colors.plane;
      paint.lineWidth = 3;
      paint.stroke();
    });

    // The plane, with an edge so it shows on light and dark backgrounds
    paint.save();
    paint.globalAlpha = visible;
    paint.translate(plane.x, plane.y);
    paint.rotate(plane.angle + Math.PI / 2);
    paint.scale(1.15, 1.15);
    paint.translate(-12, -12);
    paint.lineJoin = "round";
    paint.lineWidth = 3;
    paint.strokeStyle = colors.edge;
    paint.stroke(planeShape);
    paint.fillStyle = colors.plane;
    paint.fill(planeShape);
    paint.restore();
    paint.globalAlpha = 1;
  }

  function step(now) {
    var steps = Math.min((now - lastTime) / 16.7, 3);
    lastTime = now;
    var speed = move(steps, now);
    draw(now);

    // Stop drawing once it has landed and the trail is gone, so a resting page uses no power
    var isResting = speed < 0.05 && !target && trail.length === 0 && rings.length === 0 && Math.abs(visible - (isTyping ? 0 : 1)) < 0.01;
    frame = isResting ? 0 : requestAnimationFrame(step);
  }

  function wake() {
    if (isOn && plane && !frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(step);
    }
  }

  function clear() {
    cancelAnimationFrame(frame);
    frame = 0;
    plane = null;
    trail = [];
    rings = [];
    paint.clearRect(0, 0, innerWidth, innerHeight);
  }

  // ===== Mouse =====
  addEventListener("pointermove", function (event) {
    if (!isOn || event.pointerType !== "mouse") {
      return;
    }
    mouse = { x: event.clientX, y: event.clientY };
    if (!plane) {
      // Fly in from the nearest side of the window
      plane = { x: mouse.x < innerWidth / 2 ? -40 : innerWidth + 40, y: mouse.y - 60, vx: 0, vy: 0, angle: mouse.x < innerWidth / 2 ? 0 : Math.PI };
    }

    var element = event.target instanceof Element ? event.target : document.body;
    isTyping = Boolean(element.closest("input[type='text'], input[type='password'], input[type='email'], input[type='number'], select, textarea"));
    target = element.closest("a, button, summary, .pick label, input[type='range']");
    wake();
  });

  addEventListener("pointerdown", function (event) {
    if (isOn && plane && event.pointerType === "mouse") {
      rings.push({ x: event.clientX, y: event.clientY, time: performance.now() });
      wake();
    }
  });

  // The mouse left the window, so stop circling
  document.documentElement.addEventListener("pointerleave", function () {
    target = null;
  });

  // ===== Buttons that lean toward the mouse =====
  document.querySelectorAll(".home-button, .primary-button, .auth-button").forEach(function (button) {
    button.addEventListener("pointermove", function (event) {
      if (isOn) {
        var box = button.getBoundingClientRect();
        var x = (event.clientX - box.left) / box.width - 0.5;
        var y = (event.clientY - box.top) / box.height - 0.5;
        button.style.translate = (x * 10).toFixed(1) + "px " + (y * 8).toFixed(1) + "px";
      }
    });
    button.addEventListener("pointerleave", function () {
      button.style.translate = "";
    });
  });

  // ===== On and off button in the footer =====
  var footer = document.querySelector("footer");
  var button = document.createElement("button");
  button.type = "button";
  button.className = "plane-toggle";

  function showChoice() {
    button.textContent = isOn ? "Turn off the plane" : "Turn on the plane";
  }

  button.addEventListener("click", function () {
    isOn = !isOn;
    try {
      localStorage.setItem("roamlo-plane", isOn ? "on" : "off");
    } catch (err) {
      // Not remembered, but it still works on this page
    }
    if (!isOn) {
      clear();
    }
    showChoice();
  });
  showChoice();
  if (footer) {
    footer.appendChild(button);
  }

  // Someone can ask for less motion while the page is open
  calm.addEventListener("change", function () {
    if (calm.matches) {
      isOn = false;
      clear();
      showChoice();
    }
  });

  // ===== Start =====
  fitCanvas();
  readColors();
  addEventListener("resize", function () {
    fitCanvas();
    wake();
  });
  new MutationObserver(readColors).observe(document.documentElement, { attributeFilter: ["data-theme"] });
});
