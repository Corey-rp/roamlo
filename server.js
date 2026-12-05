// RoamLo server: serves the website and handles registering and logging in

// ===== Modules =====
const fs = require("fs");             // reads files
const path = require("path");         // builds file paths
const express = require("express");   // web server framework
const session = require("express-session");   // remembers who is logged in
const crypt = require("crypto");      // built-in Node module for salts and password hashing
const mysql = require("mysql2");      // MySQL driver
const { passwordProblem } = require("./passwordRules");   // our rules for new passwords
const security = require("./security");   // page headers, form protection, login limits
const budgetRoutes = require("./budgetRoutes");   // saved budgets
const trackerRoutes = require("./trackerRoutes");   // spending on each trip
const { accountPages } = require("./accountPages");   // shared page layout and the login check
const { getRates } = require("./rates");   // live exchange rates

const app = express();                // creates the web server app
app.disable("x-powered-by");          // do not advertise which software we use

const port = Number(process.env.PORT) || 3000;

// ===== Middleware =====
// Adds the security headers to every page and file
app.use(security.securityHeaders);

// Refuses requests that are not for our own address
app.use((req, res, next) => {
  if (!security.isOurHost(req, port)) {
    return res.status(421).type("text").send("This address is not RoamLo.");
  }
  next();
});

// Reads form data sent with method="POST" into req.body
app.use(express.urlencoded({ extended: false }));
// Serves every file in the public folder (index.html, login.html, style.css, images...)
app.use(express.static(path.join(__dirname, "public"), {
  setHeaders(res, filePath) {
    // Pictures rarely change, so browsers may keep them for a day. Everything else is checked each time,
    // which is fast because unchanged files get a short "not modified" answer.
    if (filePath.includes(path.sep + "images" + path.sep)) {
      res.set("Cache-Control", "public, max-age=86400");
    }
  }
}));

// Refuses forms sent from other websites (renderPage is further down this file)
app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD" && !security.isFromOurSite(req)) {
    return res.status(403).send(renderPage(
      "That form did not come from RoamLo.",
      "Nothing was changed.",
      "/index.html",
      "Back to home"
    ));
  }
  next();
});

// ===== Sessions =====
// A session is how the server remembers someone between pages. The browser only holds a
// cookie with a random ID; the username stays in the server's memory.
// Someone stays logged in until they close the browser or click Log out: the cookie has no end date,
// so the browser deletes it when it closes.
const sessionCookieName = "roamlo.sid";
const unusedLimit = 24 * 60 * 60 * 1000;   // the server forgets a login nobody has used for 24 hours
const sessionStore = new session.MemoryStore();
const sessionCookie = {
  httpOnly: true,       // JavaScript in the browser cannot read the cookie
  sameSite: "lax"       // other websites cannot send it along with their own POST forms
};

app.use(session({
  name: sessionCookieName,
  // Signs the cookie so a changed ID is rejected. npm run setup saves a secret in .env.
  // Without one, a new random secret each start is fine because sessions are in memory anyway.
  secret: process.env.SESSION_SECRET || crypt.randomBytes(32).toString("hex"),
  resave: false,               // do not save again when nothing changed
  saveUninitialized: false,    // no cookie until someone logs in
  store: sessionStore,
  cookie: sessionCookie        // no maxAge, so it ends when the browser closes
}));

// A login that has not been used for 24 hours is forgotten. Using the site keeps it going.
app.use((req, res, next) => {
  if (req.session.userId) {
    if (Date.now() - (req.session.lastSeen || req.session.loginAt) >= unusedLimit) {
      return req.session.regenerate(next);   // swap in a fresh, logged-out session
    }
    req.session.lastSeen = Date.now();
  }
  next();
});

// Once an hour, remove forgotten logins from memory (nobody can use them anyway)
setInterval(() => {
  sessionStore.all((err, sessions) => {
    for (const [id, saved] of Object.entries(sessions || {})) {
      if (Date.now() - (saved.lastSeen || saved.loginAt || 0) >= unusedLimit) {
        sessionStore.destroy(id, () => {});
      }
    }
  });
}, 60 * 60 * 1000).unref();      // unref lets the server stop normally

// ===== Database connection =====
// Passwords come from environment variables (or the private .env file), never from the code.
// DBPASS belongs to the limited user made by npm run setup. The site never runs as MySQL root.
if (!process.env.DBPASS) {
  console.log("DBPASS is missing. Run npm run setup once, then start the site with npm start.");
  process.exit(1);
}
delete process.env.ROOTPASS;   // forget the root password if it was set in this window

// A pool opens a new connection by itself when MySQL restarts or drops one
const conn = mysql.createPool({
  host: "localhost",
  user: "roamlo_app",
  password: process.env.DBPASS,
  database: "roamlo",
  port: Number(process.env.DBPORT) || 3306,
  connectionLimit: 5
});

// Try to connect once at startup. If MySQL is not running, log it and keep serving pages.
conn.query("SELECT 1", err => {
  if (err) {
    console.log("Could not connect to MySQL: " + (err.message || err.code));
    console.log("The website still loads, but register and login will show an error page.");
  } else {
    console.log("Connected to the roamlo database");
  }
});

// ===== Password hashing settings =====
// The sample used 100 rounds. Real guidance is far higher (100,000+) so that
// guessing passwords from a stolen table is slow. It takes a fraction of a second per login.
const hashRounds = 100000;
const hashLength = 64;          // 64 bytes = 128 hex characters (matches CHAR(128) in setup.sql)
const hashDigest = "sha512";

// Turns a plain password and a salt into a hex hash string
function hashPassword(plainPass, salt) {
  return crypt.pbkdf2Sync(plainPass, salt, hashRounds, hashLength, hashDigest).toString("hex");
}

// Used when a username does not exist, so that case takes as long as a wrong password
const dummySalt = crypt.randomBytes(16).toString("hex");

// ===== HTML helpers =====
// Makes user-typed text safe to put inside HTML (stops <script> tags and similar)
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Builds a full response page that uses the same photo layout as login.html and register.html.
// heading, message, linkHref and linkText are written by us; only escaped text goes in message.
function renderPage(heading, message, linkHref, linkText) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <!-- Sets the character encoding and makes the page responsive -->
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">

  <!-- Page title shown in the browser tab -->
  <title>RoamLo | ${heading}</title>

  <!-- Loads the Outfit font from Google Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;700;800&display=swap">

  <link rel="icon" href="/favicon.svg">        <!-- Browser tab icon -->
  <link rel="stylesheet" href="/style.css">    <!-- Shared colors and the theme toggle -->
  <link rel="stylesheet" href="/site.css">     <!-- Top bar and shared look -->
  <link rel="stylesheet" href="/scene.css">    <!-- The mountain scene -->
  <link rel="stylesheet" href="/auth.css">     <!-- Layout for the login and register pages -->
  <script src="/script.js"></script>           <!-- Loads the light / dark mode script -->
  <script src="/cursor.js"></script>           <!-- The little plane that follows the mouse -->
  <script src="/account.js"></script>          <!-- Shows the username and Log out button -->
  <script src="/auth.js"></script>             <!-- The moving parts of this page -->
</head>

<body class="site-body auth-body">

  <!-- Lets keyboard users jump past the top bar -->
  <a class="skip-link" href="#main">Skip to content</a>

  <!-- The same mountain scene as Home, behind everything. It stays still while the page scrolls. -->
  <div class="auth-scene">
    <img class="scene scene-sky" src="/images/scene-sky.jpg" alt="">
    <div class="scene-stars"></div>
    <div class="scene-shade"></div>
    <p class="scene-word" aria-hidden="true">RoamLo</p>
    <img
      class="scene scene-land"
      src="/images/scene-land.webp"
      srcset="/images/scene-land-small.webp 1000w, /images/scene-land.webp 1672w"
      sizes="(max-aspect-ratio: 9/7) 129vh, 100vw"
      alt=""
    >
    <div class="auth-shade"></div>
  </div>

  <div class="auth-shell">

    <!-- Top bar: name, account area, theme toggle and page links -->
    <nav class="home-top" aria-label="Main">
      <!-- Page links. On phones this row slides sideways. -->
      <div class="home-links">
        <a href="/index.html">Home</a>
        <a href="/budget.html">Trip budgets</a>
        <a href="/compare.html">Compare</a>
        <a href="/surprise.html">Surprise me</a>
        <a href="/when.html">When to go</a>
        <a href="/savings.html">Savings goal</a>
        <a href="/packing.html">Packing list</a>
        <a href="/tracker">Trip tracker</a>
        <a href="/about.html">About</a>
      </div>

      <a class="login-link" href="/login.html">Log in</a>      <!-- Link to the login page, hidden after logging in -->

      <!-- Shown by account.js only when someone is logged in -->
      <div class="account-box" hidden>
        <p class="account-name"></p>      <!-- account.js fills in the username -->
        <p class="account-link"><a href="/budgets">My budgets</a></p>
        <!-- Logging out uses POST so a link on another website cannot log people out -->
        <form action="/logout" method="POST">
          <input type="hidden" name="csrf">      <!-- account.js fills in the secret form token -->
          <button type="submit" class="logout-button">Log out</button>
        </form>
      </div>

      <button type="button" class="theme-toggle">Dark mode</button>      <!-- Button that switches between light and dark mode -->
    </nav>

    <!-- Main content with the server's message and one link -->
    <main class="auth-main" id="main">
      <section class="auth-ticket auth-message">
        <div class="auth-panel">
        <h1>${heading}</h1>                                  <!-- The main message, e.g. "You have logged in successfully" -->
        <p class="auth-intro">${message}</p>                 <!-- One extra sentence of detail -->
        <a class="auth-button" href="${linkHref}">${linkText}</a>   <!-- The one next step, e.g. "Log in" -->
        </div>
      </section>
    </main>

    <!-- Footer section with project information -->
    <footer class="home-footer auth-footer">
      <p>RoamLo, a semester-long class project by Corey Richards.</p>
    </footer>

  </div>
</body>
</html>`;
}

// Sends the "something went wrong" page with status 500 and logs the real error for us
function sendServerError(res, err, linkHref) {
  console.log("Server error: " + (err.message || err.code));
  res.status(500).send(renderPage(
    "Something went wrong.",
    "Please try again in a moment.",
    linkHref,
    "Try again"
  ));
}

// Sends the register page back with a message, keeping what was typed (never the password)
const registerPage = fs.readFileSync(path.join(__dirname, "public", "register.html"), "utf8");

function sendRegisterAgain(res, status, message, username, email) {
  // Functions are used as the replacement so typed text like "$&" is never treated as a command
  const page = registerPage
    .replace('<form action="/register"', match => `<p class="auth-error" role="alert">${escapeHtml(message)}</p>\n        ` + match)
    .replace('name="username"', match => match + ` value="${escapeHtml(username)}"`)
    .replace('name="email"', match => match + ` value="${escapeHtml(email)}"`);
  res.status(status).set("Cache-Control", "no-store").send(page);
}

// ===== Register route =====
// Receives the form from register.html
app.post("/register", (req, res) => {
  // Read the form fields (trim spaces off the username and e-mail, not the password)
  // String() means an odd form (like a list instead of text) cannot crash the server
  const username = String(req.body.username || "").trim();
  const email = String(req.body.email || "").trim();
  const plainPass = String(req.body.password || "");

  // Every field is required
  if (username === "" || email === "" || plainPass === "") {
    return sendRegisterAgain(res, 400, "Please fill in every field.", username, email);
  }

  // Keep values inside the column sizes in setup.sql
  if (username.length > 50 || email.length > 255) {
    return sendRegisterAgain(res, 400, "Usernames can be up to 50 characters and e-mails up to 255.", "", "");
  }

  // Check the password rules here on the server, because the browser's checks can be skipped
  const problem = passwordProblem(plainPass, username, email);
  if (problem !== "") {
    return sendRegisterAgain(res, 400, "Please choose a stronger password. " + problem, username, email);
  }

  // Stop one address from making lots of accounts
  if (!security.allowSignUp(req)) {
    return res.status(429).set("Retry-After", "3600").send(renderPage(
      "Too many new accounts.",
      "Please wait an hour and try again.",
      "/index.html",
      "Back to home"
    ));
  }

  // Each user gets their own random salt, so two people with the same password get different hashes
  const salt = crypt.randomBytes(16).toString("hex");   // 16 bytes = 32 hex characters
  const hashedPass = hashPassword(plainPass, salt);

  // The ? placeholders let mysql2 insert the values safely (no SQL injection)
  conn.query(
    "INSERT INTO users (username, email, password_hash, salt) VALUES (?, ?, ?, ?)",
    [username, email, hashedPass, salt],
    (err) => {
      if (err) {
        security.undoSignUp(req);   // no account was made

        // The username column is UNIQUE, so a repeat name gives this error code
        if (err.code === "ER_DUP_ENTRY") {
          return sendRegisterAgain(res, 409, "That username is already taken. Please pick a different one.", username, email);
        }
        return sendServerError(res, err, "/register.html");
      }

      // Success message required by the assignment, with a link to the login page
      res.send(renderPage(
        "You have successfully registered",
        "Your RoamLo account is ready.",
        "/login.html",
        "Log in"
      ));
    }
  );
});

// ===== Login route =====
// Receives the form from login.html
app.post("/login", (req, res) => {
  // Read the form fields (trim spaces off the username, not the password)
  // String() means an odd form (like a list instead of text) cannot crash the server
  const username = String(req.body.username || "").trim();
  const plainPass = String(req.body.password || "");

  // Message used for a missing user, a wrong password, or empty fields
  const sendIncorrect = () => res.status(401).send(renderPage(
    "The login credentials were incorrect.",
    "Check your username and password and try again.",
    "/login.html",
    "Try again"
  ));

  // Message used after too many wrong passwords
  const sendTooMany = () => res.status(429).set("Retry-After", "900").send(renderPage(
    "Too many failed logins.",
    "Please wait 15 minutes and try again.",
    "/login.html",
    "Back to login"
  ));

  // Too many failures from this address: stop before doing any work
  if (security.isAddressBlocked(req)) {
    return sendTooMany();
  }

  // Empty or impossible values can never be right, so there is no password to check or count
  if (username === "" || plainPass === "" || username.length > 50) {
    return sendIncorrect();
  }

  // Look up the user by name (parameterized query)
  conn.query(
    "SELECT id, username, password_hash, salt FROM users WHERE username = ?",
    [username],
    (err, result) => {
      if (err) {
        return sendServerError(res, err, "/login.html");
      }

      // Count failures per account. The ID is used so "Corey" and "corey" share one count.
      const user = result[0];
      const account = user ? "id:" + user.id : "name:" + username.toLowerCase();
      if (security.isAccountBlocked(req, account) || security.isAddressBlocked(req)) {
        return sendTooMany();
      }

      // No user with that name
      if (!user) {
        hashPassword(plainPass, dummySalt);   // same amount of work as a real check
        security.recordFailure(req, account);
        return sendIncorrect();
      }

      // Hash the typed password with this user's saved salt, then compare the two hashes
      const typedHash = Buffer.from(hashPassword(plainPass, user.salt), "hex");
      const savedHash = Buffer.from(user.password_hash, "hex");

      // timingSafeEqual takes the same time whether the hashes differ early or late
      const matches = typedHash.length === savedHash.length &&
        crypt.timingSafeEqual(typedHash, savedHash);

      if (!matches) {
        security.recordFailure(req, account);
        return sendIncorrect();
      }
      security.clearFailures(req, account);

      // Start a brand new session ID at login, so an ID someone knew beforehand is useless
      req.session.regenerate(sessionErr => {
        if (sessionErr) {
          return sendServerError(res, sessionErr, "/login.html");
        }

        // Remember who this is. The password is never stored in the session.
        req.session.userId = user.id;
        req.session.username = user.username;
        req.session.loginAt = Date.now();   // when they logged in
        req.session.lastSeen = Date.now();  // used for the 24 hour limit
        req.session.csrfToken = security.newToken();   // secret token for this person's forms

        // Success message required by the assignment (username is escaped before going into HTML)
        res.send(renderPage(
          "You have logged in successfully",
          "Welcome back, " + escapeHtml(user.username) + ".",
          "/index.html",
          "Back to home"
        ));
      });
    }
  );
});

// ===== Who is logged in? =====
// account.js asks this on each page so the navigation can show the right thing
app.get("/me", (req, res) => {
  res.set("Cache-Control", "no-store");   // never reuse an old answer after logging in or out

  if (req.session.userId) {
    // Other websites cannot read this answer, so the form token stays secret
    return res.json({ loggedIn: true, username: req.session.username, csrfToken: req.session.csrfToken });
  }
  res.json({ loggedIn: false });
});

// The shared layout and login check used by the private pages
const pages = accountPages({ escapeHtml, renderPage });

// ===== Profile page (/profile) =====
// Shows the username that was saved in the session at login (req.session.username).
// checkVisitor sends anyone who is not logged in to a "Please log in first" page.
app.get("/profile", pages.checkVisitor("Profiles", "/index.html", "Back to home"), (req, res) => {
  // Two extra facts from the database: when the account was made and how many budgets it has.
  // The ? is filled in by mysql2, so the ID can never change the query.
  conn.query(
    "SELECT created_at, (SELECT COUNT(*) FROM budgets WHERE user_id = users.id) AS budgetCount FROM users WHERE id = ?",
    [req.session.userId],
    (err, rows) => {
      if (err) {
        return sendServerError(res, err, "/index.html");
      }
      const user = rows[0] || {};

      // Turns a date into text like "Dec 4, 2026, 3:15 PM"
      const showDate = date => new Date(date).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
      const count = Number(user.budgetCount || 0);

      // The username comes from the session, not the database. escapeHtml stops it from running as code.
      res.send(pages.sitePage(req, {
        title: "Hi, " + req.session.username,
        tagline: "Your RoamLo profile",
        current: "/profile",
        photo: "tokyo",
        content: `
    <!-- Account details. Everything here is private to the logged in user. -->
    <section class="page-section profile" aria-labelledby="profile-heading">
      <h2 id="profile-heading">Your account</h2>
      <dl class="profile-list">
        <dt>Username</dt>
        <dd>${escapeHtml(req.session.username)}</dd>
        <dt>Logged in since</dt>
        <dd>${escapeHtml(showDate(req.session.loginAt))}</dd>
        ${user.created_at ? `<dt>Member since</dt>
        <dd>${escapeHtml(showDate(user.created_at))}</dd>` : ""}
        <dt>Saved budgets</dt>
        <dd>${count}</dd>
      </dl>
      <p class="profile-links">
        <a class="primary-button" href="/budgets">My budgets</a>
        <!-- This link goes to the /logout route below, which destroys the session -->
        <a class="logout-button" href="/logout">Log out</a>
      </p>
      <p class="soft">You stay logged in until you close the browser or log out.</p>
    </section>`
      }));
    }
  );
});

// ===== Logout routes (/logout) =====
// Deletes the session on the server and removes the cookie from the browser.
// Shared by the Log out link (GET) and the older Log out form (POST).
function endSession(req, res) {
  // destroy() removes everything saved in the session (user ID, username, form token),
  // so the old cookie stops working everywhere
  req.session.destroy(err => {
    if (err) {
      return sendServerError(res, err, "/index.html");
    }

    // Remove the cookie from the browser too
    res.clearCookie(sessionCookieName, sessionCookie);
    res.send(renderPage(
      "You have logged out",
      "See you on the next trip.",
      "/login.html",
      "Log in"
    ));
  });
}

// Clicking the Log out link comes here
app.get("/logout", (req, res) => {
  res.set("Cache-Control", "no-store");   // the browser must ask the server every time, never reuse an old answer

  // A link on another website could also point here. In that case nothing is ended yet:
  // the visitor gets a page with our own Log out link to click instead.
  // (Browsers send Sec-Fetch-Site themselves, and a web page cannot fake it.)
  if (req.session.userId && !security.isFromOurSite(req)) {
    return res.send(renderPage(
      "Log out of RoamLo?",
      "Another website sent you here. Click below if you really want to log out.",
      "/logout",
      "Log out"
    ));
  }
  endSession(req, res);
});

// The older Log out form still works
app.post("/logout", (req, res) => {
  // Only this person's own Log out form has the right token
  if (req.session.userId && !security.hasValidToken(req)) {
    return res.status(403).send(renderPage(
      "That form has expired.",
      "You are still logged in. Go back to home, refresh the page and try again.",
      "/index.html",
      "Back to home"
    ));
  }
  endSession(req, res);
});

// ===== Exchange rates =====
// converter.js asks this. Only the visitor's own browser may keep the answer, for 10 minutes.
app.get("/rates", async (req, res) => {
  // Only for our own pages, because one of the services does not allow passing its rates on
  if (!security.isFromOurSite(req)) {
    return res.status(403).json({ error: "Not available to other sites" });
  }
  res.set("Cache-Control", "private, max-age=600").json(await getRates());
});

// ===== Saved budgets =====
app.use("/budgets", budgetRoutes({ conn, escapeHtml, renderPage, sendServerError }));

// ===== Trip tracker =====
app.use("/tracker", trackerRoutes({ conn, escapeHtml, renderPage, sendServerError }));

// ===== Page not found =====
// Reached only when nothing above answered
app.use((req, res) => {
  res.status(404).send(renderPage(
    "Page not found.",
    "The link may be old or mistyped.",
    "/index.html",
    "Back to home"
  ));
});

// ===== Error handler =====
// Catches anything unexpected, so visitors see a friendly page and never our file paths.
// Express knows this is an error handler because it has four parameters.
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);   // a page is already on its way, so let Express close it
  }
  // A broken link or a form that is too big is the sender's mistake, not a server problem
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).send(renderPage(
      "That request did not work.",
      "Please check the link or form and try again.",
      "/index.html",
      "Back to home"
    ));
  }
  sendServerError(res, err, "/index.html");
});

// ===== Start the server =====
// 127.0.0.1 means only this computer can connect, not others on the same Wi-Fi
app.listen(port, "127.0.0.1", () => {
  console.log("RoamLo is running at http://localhost:" + port);
});
