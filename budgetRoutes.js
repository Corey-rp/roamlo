// Saved budgets: list, save, open, change and delete.
// The rule for every query here: the owner comes from the session (req.session.userId),
// never from the URL or the form. That is what stops one person reaching another person's budgets.

const express = require("express");
const crypt = require("crypto");
const math = require("./public/budgetMath");
const { accountPages, isUuid, cleanText, savedStay, needsSetup } = require("./accountPages");

const maxBudgets = 50;      // per person
const maxNameLength = 60;   // matches VARCHAR(60) in setup.sql

// server.js passes in the tools these routes share with it
module.exports = function budgetRoutes({ conn, escapeHtml, renderPage, sendServerError }) {
  const router = express.Router();

  const pages = accountPages({ escapeHtml, renderPage });
  const tokenField = pages.tokenField;
  const sendNotFound = res => pages.sendNotFound(res, "Budget", "/budgets", "My budgets");
  const sendError = (res, err, link) => needsSetup(err) ? pages.sendNeedsSetup(res) : sendServerError(res, err, link);

  // Must be logged in, and anything that changes data needs the secret form token
  router.use(pages.checkVisitor("Saved budgets", "/budgets", "My budgets"));

  // Anything that is not a UUID is refused before it reaches the database
  router.param("id", (req, res, next, id) => isUuid(id) ? next() : sendNotFound(res));

  // Reads a budget from a form. Only these fields are used; a cost or user_id is ignored.
  // Returns null when something is not allowed. The lodging is checked by the same rules as the page.
  function readBudget(body) {
    const destination = String(body.destination || "");
    const style = String(body.style || "");
    const daysText = String(body.days || "");
    const days = /^\d{1,2}$/.test(daysText) ? Number(daysText) : NaN;

    const name = cleanText(body.name);

    if (!math.isValidChoice(destination, style, days) || [...name].length > maxNameLength) {
      return null;
    }
    const stayForm = {};
    for (const part of ["Kind", "Amount", "Per", "Currency", "Nights", "People"]) {
      const value = body["stay" + part];
      if (value !== undefined && typeof value !== "string") {
        return null;      // a list or object, for example stayKind sent twice
      }
      stayForm[part.toLowerCase()] = value || "";
    }
    const stayResult = math.readStay(stayForm, destination);
    if (stayResult.problem) {
      return null;
    }
    const stay = stayResult.stay ? JSON.stringify(stayResult.stay) : null;
    // A name with nothing visible in it gets a simple one, so its link can always be clicked
    const hasVisibleText = /[\p{L}\p{N}\p{P}\p{S}]/u.test(name);
    return { name: hasVisibleText ? name : math.destinations[destination].name, destination, days, style, stay };
  }

  function sendInvalid(res, link) {
    res.status(400).send(renderPage(
      "That budget could not be saved.",
      "Pick a destination and style from the lists, 1 to 60 days, and a name up to 60 characters. For your own lodging, use a price above zero, 1 to 60 nights and 1 to 20 people.",
      link,
      "Try again"
    ));
  }

  // ===== Page building =====
  function sitePage(req, title, tagline, content) {
    return pages.sitePage(req, { title, tagline, content, current: "/budgets", photo: "seoul" });
  }

  // Turns a saved row into text like "7 days in Tokyo, Japan (Standard style)" and its total
  function describe(row) {
    // Covers a destination that was taken off our list after it was saved
    if (!math.isValidChoice(row.destination, row.style, row.days)) {
      return { summary: "This destination is no longer available.", total: "", daily: "" };
    }
    const place = math.destinations[row.destination];
    const stay = savedStay(row.stay, row.destination);
    const cost = math.calculateBudget(row.destination, row.style, row.days, stay || undefined);
    return {
      summary: `${row.days} ${row.days === 1 ? "day" : "days"} in ${place.name} (${math.styles[row.style].name} style${stay ? ", " + math.stayKinds[stay.kind].label : ""})`,
      total: math.formatMoney("$", cost.tripUsd),
      daily: `${stay ? "On average about" : "About"} ${math.formatMoney("$", cost.dailyUsd)}${place.currency === "USD" ? "" : " or " + math.formatMoney(place.symbol, cost.dailyLocal)} per day`
    };
  }

  // <option> list for a dropdown, with the saved choice selected
  function optionList(choices, selected) {
    return Object.keys(choices).map(key =>
      `<option value="${key}"${key === selected ? " selected" : ""}>${escapeHtml(choices[key].name)}</option>`
    ).join("");
  }

  // The same for places, grouped by region and sorted A to Z
  function placeList(selected) {
    const keys = Object.keys(math.destinations).sort((a, b) => math.destinations[a].name.localeCompare(math.destinations[b].name));
    const regions = [...new Set(keys.map(key => math.destinations[key].region))].sort();
    return regions.map(region => {
      const choices = Object.fromEntries(keys.filter(key => math.destinations[key].region === region).map(key => [key, math.destinations[key]]));
      return `<optgroup label="${region}">${optionList(choices, selected)}</optgroup>`;
    }).join("");
  }

  // The "where are you staying" boxes, filled in with what was saved. They work without JavaScript.
  function stayFields(row) {
    const stay = savedStay(row.stay, row.destination) || {};
    const place = math.destinations[row.destination];
    const pick = (value, chosen) => value === chosen ? " selected" : "";
    const kinds = [["estimate", "Use RoamLo's estimate"], ...Object.keys(math.stayKinds).map(key =>
      [key, math.stayKinds[key].name + (key === "friends" ? " (free)" : "")])];
    const currencies = [...new Set(["USD", place ? place.currency : "USD"])];
    return `<fieldset class="calc-field calc-stay">
          <legend>Where are you staying?</legend>
          <select id="stay-kind" name="stayKind" autocomplete="off" aria-label="Where are you staying?">${kinds.map(([key, text]) =>
            `<option value="${key}"${pick(key, stay.kind || "estimate")}>${escapeHtml(text)}</option>`).join("")}</select>
          <div class="stay-details">
            <div class="stay-price">
              <div><label for="stay-amount">Price</label><input type="text" id="stay-amount" name="stayAmount" inputmode="decimal" maxlength="13" value="${stay.amount || ""}" autocomplete="off"></div>
              <div><label for="stay-per">For</label><select id="stay-per" name="stayPer" autocomplete="off"><option value="night"${pick("night", stay.per)}>Each night</option><option value="stay"${pick("stay", stay.per)}>The whole stay</option></select></div>
              <div><label for="stay-currency">Currency</label><select id="stay-currency" name="stayCurrency" autocomplete="off">${currencies.map(code =>
                `<option${pick(code, stay.currency)}>${code}</option>`).join("")}</select></div>
            </div>
            <div class="stay-count">
              <div><label for="stay-nights">How many nights?</label><input type="number" id="stay-nights" name="stayNights" min="1" max="${math.maxDays}" step="1" value="${stay.nights || row.days}" inputmode="numeric" autocomplete="off"></div>
              <div><label for="stay-people">People sharing it</label><input type="number" id="stay-people" name="stayPeople" min="1" max="${math.maxPeople}" step="1" value="${stay.people || 1}" inputmode="numeric" autocomplete="off"></div>
            </div>
          </div>
          <p class="stay-note">The price is only used for a hotel, rental or hostel. If you change the destination, check the currency.</p>
        </fieldset>`;
  }

  // ===== List =====
  router.get("/", (req, res) => {
    conn.query(
      "SELECT id, name, destination, days, style, stay FROM budgets WHERE user_id = ? ORDER BY created_at DESC, id",
      [req.session.userId],
      (err, rows) => {
        if (err) {
          return sendError(res, err, "/index.html");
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
          : `<p class="saved-empty">No saved budgets yet. Add one below, or plan a trip and save it.</p>`;

        res.send(sitePage(req, "My Budgets", "Trips you have saved", `
    <!-- Saved budgets, newest first. Each one opens a page where it can be changed or deleted. -->
    ${list}

    <!-- Add a new budget here (the same route as the Save button on Trip budgets) -->
    <section class="page-section" aria-labelledby="new-heading">
      <h2 id="new-heading">New budget</h2>
      <form class="calc-form new-budget" action="/budgets" method="POST">
        ${tokenField(req)}
        <input type="hidden" name="from" value="list">
        <div class="calc-field">
          <label for="name">Budget name (optional)</label>
          <input type="text" id="name" name="name" maxlength="${maxNameLength}" autocomplete="off">
        </div>
        <div class="calc-field">
          <label for="destination">Destination</label>
          <select id="destination" name="destination" autocomplete="off">${placeList("tokyo")}</select>
        </div>
        <div class="calc-field">
          <label for="days">Trip length in days</label>
          <input type="number" id="days" name="days" min="${math.minDays}" max="${math.maxDays}" step="1" value="7" inputmode="numeric" autocomplete="off" required>
        </div>
        <div class="calc-field">
          <label for="style">Spending style</label>
          <select id="style" name="style" autocomplete="off">${optionList(math.styles, "standard")}</select>
        </div>
        ${stayFields({ destination: "tokyo", days: 7, stay: null })}
        <button type="submit" class="primary-button">Add budget</button>
      </form>
      <p class="soft">Want to see the costs first? <a href="/budget.html">Plan a trip</a> and save it from there.</p>
    </section>`));
      }
    );
  });

  // ===== Save a new budget =====
  router.post("/", (req, res) => {
    const budget = readBudget(req.body);
    if (!budget) {
      return sendInvalid(res, req.body.from === "list" ? "/budgets" : "/budget.html");
    }

    saveBudget(req, res, budget, 3);
  });

  // Saves one budget. Two saves at the same moment can make MySQL cancel one, so that one tries again.
  function saveBudget(req, res, budget, triesLeft) {
    // The WHERE part saves nothing once this person has the most allowed
    conn.query(
      "INSERT INTO budgets (id, user_id, name, destination, days, style, stay) " +
      "SELECT ?, ?, ?, ?, ?, ?, ? FROM DUAL " +
      "WHERE (SELECT COUNT(*) FROM budgets AS mine WHERE mine.user_id = ?) < ?",
      [crypt.randomUUID(), req.session.userId, budget.name, budget.destination, budget.days, budget.style, budget.stay,
        req.session.userId, maxBudgets],
      (err, result) => {
        if (err && err.code === "ER_LOCK_DEADLOCK" && triesLeft > 1) {
          return saveBudget(req, res, budget, triesLeft - 1);
        }
        if (err) {
          return sendError(res, err, "/budgets");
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
  }

  // ===== Open one budget =====
  router.get("/:id", (req, res) => {
    conn.query(
      "SELECT id, name, destination, days, style, stay FROM budgets WHERE id = ? AND user_id = ?",
      [req.params.id, req.session.userId],
      (err, rows) => {
        if (err) {
          return sendError(res, err, "/budgets");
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
          <select id="destination" name="destination" autocomplete="off">${placeList(row.destination)}</select>
        </div>
        <div class="calc-field">
          <label for="days">Trip length in days</label>
          <input type="number" id="days" name="days" min="${math.minDays}" max="${math.maxDays}" step="1" value="${row.days}" inputmode="numeric" autocomplete="off" required>
        </div>
        <div class="calc-field">
          <label for="style">Spending style</label>
          <select id="style" name="style" autocomplete="off">${optionList(math.styles, row.style)}</select>
        </div>
        ${stayFields(row)}
        <button type="submit" class="primary-button">Save changes</button>
      </form>

      <!-- Right side: the saved estimate and the delete button -->
      <div class="calc-results">
        <p class="calc-label">Saved total per person</p>
        <p class="calc-total">${escapeHtml(info.total)}</p>
        <p class="calc-summary">${escapeHtml(info.summary)}</p>
        <p class="calc-daily">${escapeHtml(info.daily)}</p>
        <p class="calc-note">Sample estimate with fixed exchange rates. Flights are not included.</p>

        <p><a class="primary-button" href="/tracker/${row.id}">Track spending</a></p>

        <!-- Opens to ask again before deleting -->
        <details class="delete-box">
          <summary>Delete this budget</summary>
          <p>This cannot be undone. Its tracked spending is deleted too.</p>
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
      "UPDATE budgets SET name = ?, destination = ?, days = ?, style = ?, stay = ? WHERE id = ? AND user_id = ?",
      [budget.name, budget.destination, budget.days, budget.style, budget.stay, req.params.id, req.session.userId],
      (err, result) => {
        if (err) {
          return sendError(res, err, "/budgets");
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
          return sendError(res, err, "/budgets");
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
