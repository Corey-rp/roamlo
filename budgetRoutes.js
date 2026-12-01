// Saved budgets: list, save, open, change and delete.
// The rule for every query here: the owner comes from the session (req.session.userId),
// never from the URL or the form. That is what stops one person reaching another person's budgets.

const express = require("express");
const crypt = require("crypto");
const math = require("./public/budgetMath");
const { hasValidToken } = require("./security");

const maxBudgets = 50;      // per person
const maxNameLength = 60;   // matches VARCHAR(60) in setup.sql

// server.js passes in the tools these routes share with it
module.exports = function budgetRoutes({ conn, escapeHtml, renderPage, sendServerError }) {
  const router = express.Router();

  // ===== Checks that run before every budget route =====
  router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");   // private pages are never kept by the browser

    // Must be logged in
    if (!req.session.userId) {
      return res.status(401).send(renderPage(
        "Please log in first.",
        "Saved budgets are private to your account.",
        "/login.html",
        "Log in"
      ));
    }

    // Anything that changes data needs the secret token from this person's own pages
    if (req.method !== "GET" && req.method !== "HEAD" && !hasValidToken(req)) {
      return res.status(403).send(renderPage(
        "That form has expired.",
        "Nothing was changed. Go back, refresh the page and try again.",
        "/budgets",
        "My budgets"
      ));
    }
    next();
  });

  // Budget IDs are random UUIDs. Anything else is refused before it reaches the database.
  router.param("id", (req, res, next, id) => {
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) {
      return sendNotFound(res);
    }
    next();
  });

  // Same answer for "does not exist" and "belongs to someone else", so nobody can tell which it is
  function sendNotFound(res) {
    res.status(404).send(renderPage(
      "Budget not found.",
      "It may have been deleted, or it is not on this account.",
      "/budgets",
      "My budgets"
    ));
  }

  // Reads a budget from a form. Only these four fields are used; a cost or user_id is ignored.
  // Returns null when something is not allowed.
  function readBudget(body) {
    const destination = String(body.destination || "");
    const style = String(body.style || "");
    const daysText = String(body.days || "");
    const days = /^\d{1,2}$/.test(daysText) ? Number(daysText) : NaN;

    // Remove control characters and ones that reverse text direction, then tidy the ends
    const name = String(body.name || "").replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, "").trim();

    if (!math.isValidChoice(destination, style, days) || [...name].length > maxNameLength) {
      return null;
    }
    // A name with nothing visible in it gets a simple one, so its link can always be clicked
    const hasVisibleText = /[\p{L}\p{N}\p{P}\p{S}]/u.test(name);
    return { name: hasVisibleText ? name : math.destinations[destination].name, destination, days, style };
  }

  function sendInvalid(res, link) {
    res.status(400).send(renderPage(
      "That budget could not be saved.",
      "Pick a destination and style from the lists, 1 to 60 days, and a name up to 60 characters.",
      link,
      "Try again"
    ));
  }

  // ===== Page building =====
  // Full page with the same header and navigation as the rest of the site
  function sitePage(req, title, tagline, content) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <!-- Sets the character encoding and makes the page responsive -->
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">

  <!-- Page title shown in the browser tab -->
  <title>RoamLo | ${escapeHtml(title)}</title>

  <link rel="stylesheet" href="/style.css">    <!-- Shared site styles -->
  <script src="/script.js"></script>           <!-- Loads the light / dark mode script -->
</head>

<body>

  <!-- Header section with the page title and tagline -->
  <header class="site-header">
    <h1>${escapeHtml(title)}</h1>
    <p class="tagline">${escapeHtml(tagline)}</p>
    <button type="button" class="theme-toggle">Dark mode</button>      <!-- Button that switches between light and dark mode -->
  </header>

  <main>

    <!-- Navigation links to the other pages -->
    <nav class="page-links">
      <a href="/index.html">Home</a><br>
      <a href="/budget.html">Sample Trip Budgets</a><br>
      <a href="/about.html">About &amp; Contact</a>

      <!-- Account area -->
      <div class="account-box">
        <p class="account-name">Logged in as ${escapeHtml(req.session.username)}</p>
        <p class="account-link"><a href="/budgets">My budgets</a></p>
        <form action="/logout" method="POST">
          ${tokenField(req)}
          <button type="submit" class="logout-button">Log out</button>
        </form>
      </div>
    </nav>

    ${content}

  </main>

  <!-- Footer section with project information -->
  <footer class="site-footer">
    <p>RoamLo, a semester-long class project by Corey Richards</p>
  </footer>

</body>
</html>`;
  }

  // Hidden field with the secret form token
  function tokenField(req) {
    return `<input type="hidden" name="csrf" value="${escapeHtml(req.session.csrfToken)}">`;
  }

  // Turns a saved row into text like "7 days in Tokyo, Japan (Standard style)" and its total
  function describe(row) {
    // Covers a destination that was taken off our list after it was saved
    if (!math.isValidChoice(row.destination, row.style, row.days)) {
      return { summary: "This destination is no longer available.", total: "", daily: "" };
    }
    const place = math.destinations[row.destination];
    const cost = math.calculateBudget(row.destination, row.style, row.days);
    return {
      summary: `${row.days} ${row.days === 1 ? "day" : "days"} in ${place.name} (${math.styles[row.style].name} style)`,
      total: math.formatMoney("$", cost.tripUsd),
      daily: `About ${math.formatMoney("$", cost.dailyUsd)} or ${math.formatMoney(place.symbol, cost.dailyLocal)} per day`
    };
  }

  // <option> list for a dropdown, with the saved choice selected
  function optionList(choices, selected) {
    return Object.keys(choices).map(key =>
      `<option value="${key}"${key === selected ? " selected" : ""}>${escapeHtml(choices[key].name)}</option>`
    ).join("");
  }

  // ===== List =====
  router.get("/", (req, res) => {
    conn.query(
      "SELECT id, name, destination, days, style FROM budgets WHERE user_id = ? ORDER BY created_at DESC, id",
      [req.session.userId],
      (err, rows) => {
        if (err) {
          return sendServerError(res, err, "/index.html");
        }

        // One line per budget, or a hint when there are none
        const items = rows.map(row => {
          const info = describe(row);
          return `<li>
        <div class="saved-text">
          <a href="/budgets/${row.id}">${escapeHtml(row.name)}</a>
          <p>${escapeHtml(info.summary)}</p>
        </div>
        <p class="saved-total">${escapeHtml(info.total)}</p>
      </li>`;
        }).join("");
        const list = rows.length > 0
          ? `<ul class="saved-list">${items}</ul>`
          : `<p class="saved-empty">No saved budgets yet. Plan a trip, then save it here.</p>`;

        res.send(sitePage(req, "My Budgets", "Trips you have saved", `
    <!-- Saved budgets, newest first -->
    ${list}
    <p><a class="primary-button" href="/budget.html">Plan a trip</a></p>`));
      }
    );
  });

  // ===== Save a new budget =====
  router.post("/", (req, res) => {
    const budget = readBudget(req.body);
    if (!budget) {
      return sendInvalid(res, "/budget.html");
    }

    // The WHERE part saves nothing once this person has the most allowed
    conn.query(
      "INSERT INTO budgets (id, user_id, name, destination, days, style) " +
      "SELECT ?, ?, ?, ?, ?, ? FROM DUAL " +
      "WHERE (SELECT COUNT(*) FROM budgets AS mine WHERE mine.user_id = ?) < ?",
      [crypt.randomUUID(), req.session.userId, budget.name, budget.destination, budget.days, budget.style,
        req.session.userId, maxBudgets],
      (err, result) => {
        if (err) {
          return sendServerError(res, err, "/budget.html");
        }
        if (result.affectedRows === 0) {
          return res.status(409).send(renderPage(
            "You have reached the limit.",
            "Each account can save " + maxBudgets + " budgets. Delete one to make room.",
            "/budgets",
            "My budgets"
          ));
        }
        res.redirect(303, "/budgets");   // 303 means a refresh will not save it twice
      }
    );
  });

  // ===== Open one budget =====
  router.get("/:id", (req, res) => {
    conn.query(
      "SELECT id, name, destination, days, style FROM budgets WHERE id = ? AND user_id = ?",
      [req.params.id, req.session.userId],
      (err, rows) => {
        if (err) {
          return sendServerError(res, err, "/budgets");
        }
        if (rows.length === 0) {
          return sendNotFound(res);
        }

        const row = rows[0];
        const info = describe(row);
        res.send(sitePage(req, row.name, info.summary, `
    ${req.query.saved === "1" ? `<p class="saved-note" role="status">Your changes are saved.</p>` : ""}
    <section class="calc">

      <!-- Left side: change the saved budget -->
      <form class="calc-form" action="/budgets/${row.id}" method="POST">
        ${tokenField(req)}
        <div class="calc-field">
          <label for="name">Budget name</label>
          <input type="text" id="name" name="name" maxlength="60" value="${escapeHtml(row.name)}" autocomplete="off">
        </div>
        <div class="calc-field">
          <label for="destination">Destination</label>
          <select id="destination" name="destination" autocomplete="off">${optionList(math.destinations, row.destination)}</select>
        </div>
        <div class="calc-field">
          <label for="days">Trip length in days</label>
          <input type="number" id="days" name="days" min="${math.minDays}" max="${math.maxDays}" step="1" value="${row.days}" inputmode="numeric" autocomplete="off" required>
        </div>
        <div class="calc-field">
          <label for="style">Spending style</label>
          <select id="style" name="style" autocomplete="off">${optionList(math.styles, row.style)}</select>
        </div>
        <button type="submit" class="primary-button">Save changes</button>
      </form>

      <!-- Right side: the saved estimate and the delete button -->
      <div class="calc-results">
        <p class="calc-label">Saved total per person</p>
        <p class="calc-total">${escapeHtml(info.total)}</p>
        <p class="calc-summary">${escapeHtml(info.summary)}</p>
        <p class="calc-daily">${escapeHtml(info.daily)}</p>
        <p class="calc-note">Sample estimate with fixed exchange rates. Flights are not included.</p>

        <!-- Opens to ask again before deleting -->
        <details class="delete-box">
          <summary>Delete this budget</summary>
          <p>This cannot be undone.</p>
          <form action="/budgets/${row.id}/delete" method="POST">
            ${tokenField(req)}
            <button type="submit" class="delete-button">Delete for good</button>
          </form>
        </details>
      </div>
    </section>`));
      }
    );
  });

  // ===== Change one budget =====
  router.post("/:id", (req, res) => {
    const budget = readBudget(req.body);
    if (!budget) {
      return sendInvalid(res, "/budgets/" + req.params.id);
    }

    conn.query(
      "UPDATE budgets SET name = ?, destination = ?, days = ?, style = ? WHERE id = ? AND user_id = ?",
      [budget.name, budget.destination, budget.days, budget.style, req.params.id, req.session.userId],
      (err, result) => {
        if (err) {
          return sendServerError(res, err, "/budgets");
        }
        if (result.affectedRows === 0) {
          return sendNotFound(res);
        }
        res.redirect(303, "/budgets/" + req.params.id + "?saved=1");
      }
    );
  });

  // ===== Delete one budget =====
  router.post("/:id/delete", (req, res) => {
    conn.query(
      "DELETE FROM budgets WHERE id = ? AND user_id = ?",
      [req.params.id, req.session.userId],
      (err, result) => {
        if (err) {
          return sendServerError(res, err, "/budgets");
        }
        if (result.affectedRows === 0) {
          return sendNotFound(res);
        }
        res.redirect(303, "/budgets");
      }
    );
  });

  return router;
};
