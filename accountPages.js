// Shared by the private pages (saved budgets, trip tracker and profile): the page layout and the checks before every request

const { hasValidToken } = require("./security");
const math = require("./public/budgetMath");

// The page links in the top bar (the HTML pages have the same list)
const tabs = [
  ["/budget.html", "Trip budgets"], ["/compare.html", "Compare"], ["/surprise.html", "Surprise me"], ["/when.html", "When to go"],
  ["/savings.html", "Savings goal"], ["/packing.html", "Packing list"], ["/tracker", "Trip tracker"], ["/about.html", "About"]
];

// Budget and expense IDs are random UUIDs, like 3f2b8c1e-...
const isUuid = id => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);

// Removes control characters and ones that reverse text direction, then tidies the ends
function cleanText(text) {
  return String(text || "").replace(/[\p{Cc}‪-‮⁦-⁩]/gu, "").trim();
}

// Reads the lodging saved with a budget (JSON text, or null for our estimate).
// It is checked again with the same rules as the form, so a changed row can never break a page.
function savedStay(text, destination) {
  if (typeof text !== "string" || text === "") {
    return null;
  }
  try {
    const value = JSON.parse(text);
    const result = math.readStay({
      kind: value.kind, amount: String(value.amount || ""), per: value.per, currency: value.currency,
      nights: String(value.nights || ""), people: String(value.people || "")
    }, destination);
    return result.stay || null;
  } catch (err) {
    return null;
  }
}

// The database is missing the column for saved lodging until npm run setup runs again
function needsSetup(err) {
  return ["ER_NO_SUCH_TABLE", "ER_TABLEACCESS_DENIED_ERROR", "ER_BAD_FIELD_ERROR"].includes(err && err.code);
}

// server.js passes in the tools these pages share with it
function accountPages({ escapeHtml, renderPage }) {
  // Hidden field with the secret form token
  function tokenField(req) {
    return `<input type="hidden" name="csrf" value="${escapeHtml(req.session.csrfToken)}">`;
  }

  // Full page with the same header and navigation as the rest of the site.
  // title and tagline are escaped here. content must already be safe HTML.
  function sitePage(req, { title, tagline, content, current, photo }) {
    const links = tabs.map(([url, text]) =>
      `<a href="${url}"${url === current ? ` aria-current="page"` : ""}>${text}</a>`
    ).join("\n        ");

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <!-- Sets the character encoding and makes the page responsive -->
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">

  <!-- Page title shown in the browser tab -->
  <title>RoamLo | ${escapeHtml(title)}</title>

  <!-- Loads the Outfit font from Google Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;700;800&display=swap">

  <link rel="icon" href="/favicon.svg">        <!-- Browser tab icon -->
  <link rel="stylesheet" href="/style.css">    <!-- Shared colors and forms -->
  <link rel="stylesheet" href="/site.css">     <!-- Top bar, page header and footer -->
  <link rel="stylesheet" href="/tools.css">    <!-- Layout for the planning tools -->
  <script src="/script.js"></script>           <!-- Loads the light / dark mode script -->
  <script src="/cursor.js"></script>           <!-- The little plane that follows the mouse -->
</head>

<body class="site-body">

  <!-- Lets keyboard users jump past the top bar -->
  <a class="skip-link" href="#main">Skip to content</a>

  <!-- Photo strip with the top bar and page title -->
  <header class="page-head">
    <img class="page-head-photo" src="/images/${photo}.jpg" srcset="/images/${photo}-small.jpg 900w, /images/${photo}.jpg 1536w" sizes="100vw" alt="">      <!-- Decoration only, so screen readers skip it -->
    <div class="page-head-shade"></div>

    <!-- Top bar: name, account area, theme toggle and page links -->
    <nav class="home-top" aria-label="Main">
      <a class="home-name" href="/index.html">RoamLo</a>

      <!-- Account area -->
      <div class="account-box">
        <p class="account-name">Logged in as ${escapeHtml(req.session.username)}</p>
        <p class="account-link"><a href="/budgets"${current === "/budgets" ? ` aria-current="page"` : ""}>My budgets</a></p>
        <p class="account-link"><a href="/profile"${current === "/profile" ? ` aria-current="page"` : ""}>Profile</a></p>
        <!-- Log out is a plain link to /logout, which ends the session on the server -->
        <a class="logout-button" href="/logout">Log out</a>
      </div>

      <button type="button" class="theme-toggle">Dark mode</button>      <!-- Button that switches between light and dark mode -->

      <!-- Page links. On phones this row slides sideways. -->
      <div class="home-links">
        ${links}
      </div>
    </nav>

    <!-- Page title -->
    <div class="page-title">
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(tagline)}</p>
    </div>
  </header>

  <main class="page-main" id="main">

    ${content}

  </main>

  <!-- Footer section with project information -->
  <footer class="home-footer">
    <p>RoamLo, a semester-long class project by Corey Richards.</p>
  </footer>

</body>
</html>`;
  }

  // Runs before every private route. "what" names the pages, for example "Saved budgets".
  function checkVisitor(what, homeLink, homeText) {
    return (req, res, next) => {
      res.set("Cache-Control", "no-store");   // private pages are never kept by the browser

      // Must be logged in
      if (!req.session.userId) {
        return res.status(401).send(renderPage(
          "Please log in first.",
          what + " are private to your account.",
          "/login.html",
          "Log in"
        ));
      }

      // Anything that changes data needs the secret token from this person's own pages
      if (req.method !== "GET" && req.method !== "HEAD" && !hasValidToken(req)) {
        return res.status(403).send(renderPage(
          "That form has expired.",
          "Nothing was changed. Go back, refresh the page and try again.",
          homeLink,
          homeText
        ));
      }
      next();
    };
  }

  // Same answer for "does not exist" and "belongs to someone else", so nobody can tell which it is
  function sendNotFound(res, what, link, linkText) {
    res.status(404).send(renderPage(
      what + " not found.",
      "It may have been deleted, or it is not on this account.",
      link,
      linkText
    ));
  }

  // Shown when the database needs npm run setup again (a new table or column)
  function sendNeedsSetup(res) {
    console.log("The database needs an update. Run npm run setup once, then restart the site.");
    res.status(503).send(renderPage(
      "This part of RoamLo is being updated.",
      "Please come back later.",
      "/index.html",
      "Back to home"
    ));
  }

  return { tokenField, sitePage, checkVisitor, sendNotFound, sendNeedsSetup };
}

module.exports = { accountPages, isUuid, cleanText, savedStay, needsSetup };
