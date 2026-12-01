// Security helpers for server.js: page headers, form protection and login limits

const crypt = require("crypto");

// ===== Page headers =====
// Tells browsers what RoamLo pages may do
function securityHeaders(req, res, next) {
  res.set({
    // Only run scripts from our own files, so injected code does not run even if it gets onto a page.
    // frame-ancestors stops other sites from hiding our buttons inside their pages (clickjacking).
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; " +
      "font-src https://fonts.gstatic.com; img-src 'self'; object-src 'none'; base-uri 'none'; " +
      "form-action 'self'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",      // do not guess file types
    "Referrer-Policy": "same-origin"          // do not tell other sites which page someone came from
  });
  next();
}

// ===== Site address check =====
// Only answers to our own address. Without this, another website could point its name at this
// computer and pretend to be us. Set SITE_HOST when the site goes online.
function isOurHost(req, port) {
  const allowed = ["localhost:" + port, "127.0.0.1:" + port];
  if (process.env.SITE_HOST) {
    allowed.push(process.env.SITE_HOST);
  }
  return allowed.includes(String(req.get("Host")).toLowerCase());
}

// ===== Form protection =====
// Refuses forms that were sent from another website. Browsers add these headers themselves,
// and a web page cannot fake them.
function isFromOurSite(req) {
  const site = req.get("Sec-Fetch-Site");
  if (site && site !== "same-origin" && site !== "none") {
    return false;
  }

  const origin = req.get("Origin");
  if (!origin) {
    return true;   // tools like curl send no Origin, and they do not carry anyone's cookies
  }
  try {
    return new URL(origin).host === req.get("Host");
  } catch {
    return false;   // "null" or nonsense
  }
}

// Makes a secret token for one login session
function newToken() {
  return crypt.randomBytes(32).toString("hex");
}

// True when a form sent back the token from this person's own session.
// Both are hashed first so they are always the same length to compare.
function hasValidToken(req) {
  const expected = req.session.csrfToken;
  if (typeof expected !== "string") {
    return false;
  }
  const hash = text => crypt.createHash("sha256").update(text).digest();
  return crypt.timingSafeEqual(hash(String(req.body.csrf || "")), hash(expected));
}

// ===== Login limits =====
const limitWindow = 15 * 60 * 1000;   // 15 minutes in milliseconds
const maxPerAccount = 5;              // wrong passwords for one account from one address
const maxPerAddress = 30;             // wrong passwords from one address for all accounts together
const failures = new Map();           // key -> { count, start }

// How many recent failures a key has
function recentFailures(key) {
  const entry = failures.get(key);
  if (!entry || Date.now() - entry.start >= limitWindow) {
    failures.delete(key);
    return 0;
  }
  return entry.count;
}

// Adds one failure
function addFailure(key) {
  // Keep the list from growing forever
  if (failures.size > 10000) {
    for (const oldKey of failures.keys()) {
      recentFailures(oldKey);   // removes it if it has expired
    }
  }
  const count = recentFailures(key);
  if (count === 0) {
    failures.set(key, { count: 1, start: Date.now() });
  } else {
    failures.get(key).count = count + 1;
  }
}

// The account is counted together with the address, so a stranger elsewhere cannot lock someone out
const accountKey = (req, account) => "account|" + req.ip + "|" + account;
const addressKey = req => "address|" + req.ip;

function isAddressBlocked(req) {
  return recentFailures(addressKey(req)) >= maxPerAddress;
}

function isAccountBlocked(req, account) {
  return recentFailures(accountKey(req, account)) >= maxPerAccount;
}

function recordFailure(req, account) {
  addFailure(addressKey(req));
  addFailure(accountKey(req, account));
}

// ===== Sign-up limit =====
const signUpWindow = 60 * 60 * 1000;   // 1 hour in milliseconds
const maxSignUps = 10;                 // new accounts from one address in that time
const maxTries = 30;                   // tries from one address in that time, taken names included
const signUps = new Map();             // address -> { count, tries, start }

// Counts a new account, and says whether this address is still within the limit
function allowSignUp(req) {
  const now = Date.now();
  for (const [address, entry] of signUps) {
    if (now - entry.start >= signUpWindow) {
      signUps.delete(address);   // forget old ones
    }
  }
  const entry = signUps.get(req.ip) || { count: 0, tries: 0, start: now };
  if (entry.count >= maxSignUps || entry.tries >= maxTries) {
    return false;
  }
  entry.count += 1;
  entry.tries += 1;
  signUps.set(req.ip, entry);
  return true;
}

// Gives the sign-up back when no account was made, for example when the name was taken
function undoSignUp(req) {
  const entry = signUps.get(req.ip);
  if (entry && entry.count > 0) {
    entry.count -= 1;
  }
}

// A correct password clears that account's count
function clearFailures(req, account) {
  failures.delete(accountKey(req, account));
}

module.exports = {
  securityHeaders, isOurHost, isFromOurSite, newToken, hasValidToken,
  allowSignUp, undoSignUp, isAddressBlocked, isAccountBlocked, recordFailure, clearFailures
};
