// Trip tracker: what was really spent on each saved budget.
// The rule for every query here: the budget must belong to the person in the session (req.session.userId).
// Nothing in the URL or the form can change whose trip it is.

const express = require("express");
const crypt = require("crypto");
const math = require("./public/budgetMath");
const { accountPages, isUuid, cleanText, savedStay, needsSetup } = require("./accountPages");
const { getRates } = require("./rates");

const maxExpenses = 300;    // per trip
const maxNoteLength = 80;   // matches VARCHAR(80) in setup.sql
const categoryNames = Object.fromEntries(math.categories.map(category => [category.key, category.label]));

// 12.5 to "$12.50"
function money(amount) {
  return (amount < 0 ? "-$" : "$") + Math.abs(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// True for a real date like "2026-12-01". Dates like February 30 are refused.
function isDate(text) {
  if (!/^20\d\d-\d\d-\d\d$/.test(text)) {
    return false;
  }
  const date = new Date(text + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

// "2026-12-01" to "Dec 1, 2026"
function showDate(text) {
  return new Date(text + "T00:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

// server.js passes in the tools these routes share with it
module.exports = function trackerRoutes({ conn, escapeHtml, renderPage, sendServerError }) {
  const router = express.Router();
  const pages = accountPages({ escapeHtml, renderPage });
  const sendNotFound = res => pages.sendNotFound(res, "Trip", "/tracker", "Trip tracker");

  router.use(pages.checkVisitor("Tracked trips", "/tracker", "Trip tracker"));

  // Anything that is not a UUID is refused before it reaches the database
  for (const name of ["id", "expenseId"]) {
    router.param(name, (req, res, next, value) => isUuid(value) ? next() : sendNotFound(res));
  }

  // The tracker's table is made by npm run setup, so explain that if it is not there yet
  function sendProblem(res, err, link) {
    if (needsSetup(err)) {
      console.log("The trip tracker needs the newest tables. Run npm run setup once, then restart the site.");
      return res.status(503).send(renderPage(
        "The trip tracker is not set up yet.",
        "Please come back later.",
        "/index.html",
        "Back to home"
      ));
    }
    sendServerError(res, err, link);
  }

  // The planned cost, or null when the destination is no longer on our list
  function plannedCost(row) {
    if (!math.isValidChoice(row.destination, row.style, row.days)) {
      return null;
    }
    return math.calculateBudget(row.destination, row.style, row.days, savedStay(row.stay, row.destination) || undefined);
  }

  // Dollars are always allowed, and so is the place's own currency
  function currenciesFor(row) {
    const place = plannedCost(row) ? math.destinations[row.destination] : null;
    return [...new Set(place ? [place.currency, "USD"] : ["USD"])];
  }

  // Reads an expense from a form. Returns null when something is not allowed.
  function readExpense(body, row) {
    const category = String(body.category || "");
    const currency = String(body.currency || "");
    const amountText = String(body.amount || "").trim();
    const date = String(body.date || "");
    const note = cleanText(body.note);
    const isAllowed = Object.hasOwn(categoryNames, category) && currenciesFor(row).includes(currency) &&
      /^\d{1,9}(\.\d{1,2})?$/.test(amountText) && Number(amountText) > 0 && isDate(date) && [...note].length <= maxNoteLength;
    return isAllowed ? { category, currency, amount: Number(amountText), date, note } : null;
  }

  // One of this person's own budgets
  function findBudget(req, res, done) {
    conn.query(
      "SELECT id, name, destination, days, style, stay FROM budgets WHERE id = ? AND user_id = ?",
      [req.params.id, req.session.userId],
      (err, rows) => {
        if (err) {
          return sendProblem(res, err, "/tracker");
        }
        if (rows.length === 0) {
          return sendNotFound(res);
        }
        done(rows[0]);
      }
    );
  }

  // ===== List of trips =====
  router.get("/", (req, res) => {
    conn.query(
      "SELECT budgets.id, name, destination, days, style, stay, COALESCE(SUM(expenses.usd), 0) AS spent " +
      "FROM budgets LEFT JOIN expenses ON expenses.budget_id = budgets.id " +
      "WHERE budgets.user_id = ? GROUP BY budgets.id ORDER BY budgets.created_at DESC, budgets.id",
      [req.session.userId],
      (err, rows) => {
        if (err) {
          return sendProblem(res, err, "/index.html");
        }
        const items = rows.map(row => {
          const planned = plannedCost(row);
          return `<li>
        <div class="saved-text">
          <a href="/tracker/${row.id}">${escapeHtml(row.name)}</a>
          <p>${planned ? `Planned ${money(planned.tripUsd)} for ${escapeHtml(math.destinations[row.destination].name)}` : "This destination is no longer available."}</p>
        </div>
        <p class="saved-total">${money(Number(row.spent))}</p>
      </li>`;
        }).join("");

        res.send(pages.sitePage(req, {
          title: "Trip Tracker", tagline: "What you planned, and what you really spent", current: "/tracker", photo: "marrakech",
          content: rows.length > 0
            ? `<!-- Saved budgets, newest first, with what was spent so far -->
    <h2>Pick a trip</h2>
    <ul class="saved-list">${items}</ul>`
            : `<p class="saved-empty">Save a trip budget first, then track your spending here.</p>
    <p><a class="primary-button" href="/budget.html">Plan a trip</a></p>`
        }));
      }
    );
  });

  // ===== One trip =====
  router.get("/:id", (req, res) => {
    findBudget(req, res, row => {
      conn.query(
        "SELECT id, category, amount, currency, usd, note, DATE_FORMAT(spent_on, '%Y-%m-%d') AS date FROM expenses " +
        "WHERE budget_id = ? ORDER BY spent_on DESC, created_at DESC, id",
        [row.id],
        (err, expenses) => {
          if (err) {
            return sendProblem(res, err, "/tracker");
          }
          res.send(pages.sitePage(req, {
            title: row.name, tagline: "Trip tracker", current: "/tracker", photo: "marrakech", content: tripContent(req, row, expenses)
          }));
        }
      );
    });
  });

  // Everything below the header on one trip's page
  function tripContent(req, row, expenses) {
    const planned = plannedCost(row);

    // Add up cents, so 0.1 + 0.2 never shows as 0.30000000000000004
    const spentCents = category => expenses.filter(one => !category || one.category === category)
      .reduce((total, one) => total + Math.round(Number(one.usd) * 100), 0);
    const spent = spentCents() / 100;
    const left = planned ? planned.tripUsd - spent : 0;

    const summary = planned
      ? `<p class="tracker-label">${left < 0 ? "Over budget by" : "Left to spend"}</p>
        <p class="tracker-left${left < 0 ? " is-over" : ""}">${money(Math.abs(left))}</p>
        <p class="soft">${money(spent)} spent of ${money(planned.tripUsd)} planned</p>`
      : `<p class="tracker-label">Spent so far</p>
        <p class="tracker-left">${money(spent)}</p>
        <p class="soft">This destination is no longer available, so there is no plan to compare with.</p>`;

    const bars = math.categories.map((category, index) => {
      const used = spentCents(category.key) / 100;
      const goal = planned ? planned.rows[index].tripUsd : 0;
      const isOver = planned && used > goal;
      return `<li>
          <strong>${category.label}</strong>
          <span${isOver ? ` class="is-over"` : ""}>${money(used)}${planned ? ` of ${money(goal)}${isOver ? ", over" : ""}` : ""}</span>
          ${planned ? `<progress max="${Math.max(goal, 1)}" value="${Math.min(used, Math.max(goal, 1))}" aria-label="${category.label}"></progress>` : ""}
        </li>`;
    }).join("");

    const list = expenses.map(one => `<li>
        <p class="soft">${showDate(one.date)}</p>
        <p>${escapeHtml(one.note || categoryNames[one.category] || "Other")}${one.note ? ` <span class="soft">${categoryNames[one.category] || "Other"}</span>` : ""}</p>
        <p class="tracker-amount">${money(Number(one.usd))}${one.currency === "USD" ? "" : `<br><span class="soft">${Number(one.amount).toLocaleString("en-US")} ${escapeHtml(one.currency)}</span>`}</p>
        <form action="/tracker/${row.id}/${one.id}/delete" method="POST">
          ${pages.tokenField(req)}
          <button type="submit" class="quiet-button" aria-label="Delete ${escapeHtml(one.note || categoryNames[one.category] || "expense")}, ${money(Number(one.usd))}">Delete</button>
        </form>
      </li>`).join("");

    return `<div class="tracker">

      <!-- What is left, and one bar for each kind of cost -->
      <section aria-label="Budget so far">
        ${summary}
        <ul class="tracker-bars">${bars}</ul>
        <p class="tool-links"><a href="/tracker">All trips</a> <a href="/budgets/${row.id}">Change the plan</a></p>
      </section>

      <!-- Add something -->
      <form class="tracker-form" action="/tracker/${row.id}" method="POST">
        ${pages.tokenField(req)}
        <h2>Add spending</h2>
        <div class="tracker-money">
          <div class="calc-field">
            <label for="amount">Amount</label>
            <input type="number" id="amount" name="amount" min="0.01" max="999999999" step="0.01" inputmode="decimal" autocomplete="off" required>
          </div>
          <div class="calc-field">
            <label for="currency">Currency</label>
            <select id="currency" name="currency" autocomplete="off">${currenciesFor(row).map(code => `<option>${code}</option>`).join("")}</select>
          </div>
        </div>
        <div class="calc-field">
          <label for="category">Kind</label>
          <select id="category" name="category" autocomplete="off">${math.categories.map(one => `<option value="${one.key}"${one.key === "food" ? " selected" : ""}>${one.label}</option>`).join("")}</select>
        </div>
        <div class="calc-field">
          <label for="date">Date</label>
          <input type="date" id="date" name="date" min="2000-01-01" max="2099-12-31" value="${new Date().toISOString().slice(0, 10)}" autocomplete="off" required>
        </div>
        <div class="calc-field">
          <label for="note">Note (optional)</label>
          <input type="text" id="note" name="note" maxlength="${maxNoteLength}" autocomplete="off">
        </div>
        <button type="submit" class="primary-button">Add</button>
      </form>
    </div>

    <!-- Everything spent so far, newest first -->
    <section class="page-section" aria-labelledby="list-heading">
      <h2 id="list-heading">Spending so far</h2>
      ${expenses.length > 0 ? `<ul class="tracker-list">${list}</ul>` : `<p class="soft">Nothing yet. Add your first expense above.</p>`}
    </section>`;
  }

  // ===== Add an expense =====
  router.post("/:id", (req, res) => {
    findBudget(req, res, async row => {
      const expense = readExpense(req.body, row);
      if (!expense) {
        return res.status(400).send(renderPage(
          "That expense could not be saved.",
          "Use an amount above zero, a kind and currency from the lists, a real date, and a note up to " + maxNoteLength + " characters.",
          "/tracker/" + row.id,
          "Try again"
        ));
      }

      // Turned into dollars once, with today's rate, so old expenses never change by themselves
      const { rates } = await getRates();
      const usd = Math.round(expense.amount / (expense.currency === "USD" ? 1 : rates[expense.currency]) * 100) / 100;
      saveExpense(req, res, row.id, expense, usd, 3);
    });
  });

  // Saves one expense. Two saves at the same moment can make MySQL cancel one, so that one tries again.
  function saveExpense(req, res, budgetId, expense, usd, triesLeft) {
    // The owner is checked again in the same query that saves, and nothing is saved past the limit
    conn.query(
      "INSERT INTO expenses (id, budget_id, category, amount, currency, usd, spent_on, note) " +
      "SELECT ?, budgets.id, ?, ?, ?, ?, ?, ? FROM budgets WHERE budgets.id = ? AND budgets.user_id = ? " +
      "AND (SELECT COUNT(*) FROM expenses AS mine WHERE mine.budget_id = budgets.id) < ?",
      [crypt.randomUUID(), expense.category, expense.amount, expense.currency, usd, expense.date, expense.note,
        budgetId, req.session.userId, maxExpenses],
      (err, result) => {
        if (err && err.code === "ER_LOCK_DEADLOCK" && triesLeft > 1) {
          return saveExpense(req, res, budgetId, expense, usd, triesLeft - 1);
        }
        if (err) {
          return sendProblem(res, err, "/tracker/" + budgetId);
        }
        if (result.affectedRows === 0) {
          return res.status(409).send(renderPage(
            "You have reached the limit.",
            "Each trip can have " + maxExpenses + " expenses. Delete one to make room.",
            "/tracker/" + budgetId,
            "Back to the trip"
          ));
        }
        res.redirect(303, "/tracker/" + budgetId);   // 303 means a refresh will not save it twice
      }
    );
  }

  // ===== Delete an expense =====
  router.post("/:id/:expenseId/delete", (req, res) => {
    // Only deletes when the expense, the budget and the owner all match
    conn.query(
      "DELETE FROM expenses WHERE id = ? AND budget_id = ? AND budget_id IN (SELECT id FROM budgets WHERE user_id = ?)",
      [req.params.expenseId, req.params.id, req.session.userId],
      (err, result) => {
        if (err) {
          return sendProblem(res, err, "/tracker");
        }
        if (result.affectedRows === 0) {
          return sendNotFound(res);
        }
        res.redirect(303, "/tracker/" + req.params.id);
      }
    );
  });

  return router;
};
