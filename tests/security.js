// Attack tests: tries to break into other accounts, and checks that normal use still works.
// Started by run.js, which prepares a temporary copy of the site and a temporary MySQL server.

const { spawn } = require("child_process"), fs = require("fs"), path = require("path"), net = require("net"), os = require("os");
const mysql = require("mysql2/promise");
const FOLDER = process.env.TEST_FOLDER, APP = path.join(FOLDER, "app"), PORT = Number(process.env.TEST_PORT), DBPORT = Number(process.env.DBPORT), B = "http://localhost:" + PORT;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const put = (name, text) => fs.writeFileSync(path.join(FOLDER, name), String(text));
let fail = 0, pass = 0; const ok = (n, c, x = "") => { c ? pass++ : fail++; if (!c || process.env.V) console.log((c ? "PASS " : "FAIL ") + n, x); };
const clock = h => put("clock.txt", h * 3600000); clock(0); put("rates.txt", "good"); put("asked.txt", 0);
let srv, log = "";
const start = async () => {
  const env = { ...process.env, PORT: String(PORT) }; delete env.ROOTPASS; delete env.DBPASS;
  srv = spawn(process.execPath, ["--env-file-if-exists=.env", "--require", path.join(__dirname, "preload.js"), "server.js"], { cwd: APP, env });
  srv.stdout.on("data", d => log += d); srv.stderr.on("data", d => log += d);
  for (let i = 0; i < 40; i++) { try { await fetch(B + "/me"); await sleep(400); return; } catch { await sleep(200); } }
};
const stop = async () => { srv.kill(); await sleep(400); };
const req = async (m, p, b, c, h = {}) => { const r = await fetch(B + p, { method: m, redirect: "manual", body: b === undefined ? undefined : typeof b === "string" ? b : new URLSearchParams(b), headers: { ...(c ? { cookie: c } : {}), ...(b === undefined ? {} : { "content-type": "application/x-www-form-urlencoded" }), ...h } }); return { s: r.status, t: await r.text(), h: r.headers }; };
const PW = "lemon kayak 42";
const login = async (u, p = PW) => { const r = await req("POST", "/login", { username: u, password: p }); const c = (r.h.get("set-cookie") || "").split(";")[0]; const me = c ? JSON.parse((await req("GET", "/me", undefined, c)).t) : {}; return { r, c, k: me.csrfToken }; };
const good = { destination: "tokyo", days: "7", style: "standard", name: "Trip" };
(async () => {
  const root = await mysql.createConnection({ host: "127.0.0.1", port: DBPORT, user: "root", password: process.env.TEST_ROOTPASS });
  const rows = async () => (await root.query("SELECT * FROM roamlo.budgets ORDER BY id"))[0];
  await root.query("DELETE FROM roamlo.users");
  await start();
  for (const u of ["alice", "bob", "carol"]) ok("register " + u, /You have successfully registered/.test((await req("POST", "/register", { username: u, email: "e@x.co", password: PW })).t));
  const A = await login("alice"), Bb = await login("bob");
  ok("login message", /You have logged in successfully/.test(A.r.t)); ok("tokens differ", A.k && Bb.k && A.k !== Bb.k && A.k.length === 64);
  // normal use
  let r = await req("POST", "/budgets", { ...good, csrf: A.k, user_id: "2", cost: "1", id: "x" }, A.c);
  ok("save -> 303 list", r.s === 303 && r.h.get("location") === "/budgets", r.s + r.t.slice(0, 80));
  let all = await rows(); const id = all[0] && all[0].id;
  const [[alice]] = await root.query("SELECT id FROM roamlo.users WHERE username='alice'");
  ok("fake user_id ignored, owner is session", all.length === 1 && all[0].user_id === alice.id);
  r = await req("GET", "/budgets", undefined, A.c); ok("list shows it, server cost", r.t.includes(id) && r.t.includes("$511") && r.h.get("cache-control") === "no-store");
  r = await req("GET", "/budgets/" + id, undefined, A.c); ok("open own", r.s === 200 && r.t.includes("$511"));
  r = await req("POST", "/budgets/" + id, { ...good, csrf: A.k }, A.c); ok("save with no changes is not 404", r.s === 303, r.s);
  r = await req("POST", "/budgets/" + id, { ...good, name: "Renamed", days: "10", csrf: A.k, user_id: "99" }, A.c); ok("change own", r.s === 303 && /saved=1$/.test(r.h.get("location")) && (await rows())[0].name === "Renamed" && (await rows())[0].user_id === alice.id);
  r = await req("POST", "/logout", { csrf: A.k }, A.c); const A2 = await login("alice");
  ok("survives logout", (await req("GET", "/budgets", undefined, A2.c)).t.includes("Renamed"));
  ok("old cookie dead", (await req("GET", "/budgets", undefined, A.c)).s === 401);
  // IDOR
  const before = JSON.stringify(await rows()); const missing = "00000000-0000-4000-8000-000000000000";
  ok("bob list is empty", !(await req("GET", "/budgets", undefined, Bb.c)).t.includes("Renamed"));
  for (const [n, m, p, b] of [["open", "GET", "/budgets/" + id], ["change", "POST", "/budgets/" + id, { ...good, name: "HACK" }], ["delete", "POST", "/budgets/" + id + "/delete", {}]]) {
    const x = await req(m, p, b && { ...b, csrf: Bb.k, user_id: String(alice.id), userId: String(alice.id) }, Bb.c), y = await req(m, p.replace(id, missing), b && { ...b, csrf: Bb.k }, Bb.c);
    ok("IDOR " + n + " -> 404, same as missing", x.s === 404 && y.s === 404 && x.t === y.t && !x.t.includes("Renamed"), x.s);
  }
  for (const q of ["?user_id=" + alice.id, "?userId=" + alice.id]) ok("query owner ignored", !(await req("GET", "/budgets" + q, undefined, Bb.c)).t.includes("Renamed") && (await req("GET", "/budgets/" + id + q, undefined, Bb.c)).s === 404);
  for (const h of [{ "x-user-id": String(alice.id) }, { "x-original-url": "/budgets/" + id }, { "x-http-method-override": "DELETE" }]) ok("header trick", (await req("GET", "/budgets/" + id, undefined, Bb.c, h)).s === 404);
  for (const p of ["/budgets/" + id.toUpperCase(), "/budgets/" + id + "/", "/BUDGETS/" + id, "/budgets//" + id, "/budgets/" + id + "%00", "/budgets/..%2f" + id, "/budgets/0", "/budgets/" + id + "'%20OR%20'1'='1", "/budgets/%27%20OR%201=1--%20", "/budgets/%E0%A4%A", "/budgets/" + "a".repeat(5000)]) { const x = await req("GET", p, undefined, Bb.c); ok("URL trick " + p.slice(0, 40), x.s >= 400 && !x.t.includes("Renamed") && !/node_modules|server\.js|SQL/i.test(x.t), x.s); }
  for (const m of ["PUT", "PATCH", "DELETE"]) ok(m + " refused", (await req(m, "/budgets/" + id, { ...good, csrf: Bb.k }, Bb.c)).s >= 400);
  for (const [m, p] of [["GET", "/budgets"], ["GET", "/budgets/" + id], ["POST", "/budgets"], ["POST", "/budgets/" + id], ["POST", "/budgets/" + id + "/delete"]]) ok("logged out " + m + p.slice(0, 12), (await req(m, p, m === "POST" ? good : undefined)).s === 401);
  // CSRF
  for (const k of [undefined, "", "x", A2.k, Bb.k.slice(0, 63) + "!", "\u00e9".repeat(64), Bb.k + Bb.k]) for (const p of ["/budgets", "/budgets/" + id, "/budgets/" + id + "/delete"]) ok("bad token", (await req("POST", p, { ...good, ...(k === undefined ? {} : { csrf: k }) }, Bb.c)).s === 403);
  ok("token in URL not accepted", (await req("POST", "/budgets?csrf=" + Bb.k, good, Bb.c)).s === 403);
  ok("token twice not accepted", (await req("POST", "/budgets", "csrf=" + Bb.k + "&csrf=" + Bb.k + "&destination=tokyo&days=7&style=standard", Bb.c)).s === 403);
  for (const h of [{ origin: "https://evil.example" }, { origin: "null" }, { origin: "http://localhost:9999" }, { origin: "http://localhost:" + PORT + ".evil.example" }, { "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "same-site" }])
    for (const p of ["/budgets", "/login", "/register", "/logout"]) ok("cross-site " + JSON.stringify(h) + p, (await req("POST", p, { ...good, csrf: Bb.k, username: "alice", password: PW }, Bb.c, h)).s === 403);
  ok("logout without token refused", (await req("POST", "/logout", {}, Bb.c)).s === 403 && JSON.parse((await req("GET", "/me", undefined, Bb.c)).t).loggedIn);
  ok("/me not readable cross-site", !(await req("GET", "/me", undefined, Bb.c, { origin: "https://evil.example" })).h.get("access-control-allow-origin"));
  ok("nothing changed by attacks", JSON.stringify(await rows()) === before);
  // bad values
  const bads = [{ days: "-5" }, { days: "0" }, { days: "61" }, { days: "9999" }, { days: "7.5" }, { days: "1e1" }, { days: " 7" }, { days: "0x7" }, { days: "\u0667" }, { days: "" }, { destination: "hacked" }, { destination: "constructor" }, { destination: "__proto__" }, { destination: "toString" }, { destination: "" }, { destination: "Tokyo" }, { style: "hacked" }, { style: "__proto__" }, { style: "hasOwnProperty" }, { name: "x".repeat(61) }, { name: "\u{1F30D}".repeat(61) }];
  for (const b of bads) for (const p of ["/budgets", "/budgets/" + id]) ok("bad value " + JSON.stringify(b).slice(0, 40), (await req("POST", p, { ...good, ...b, csrf: A2.k }, A2.c)).s === 400);
  for (const s of ["destination=tokyo&destination=seoul&days=7&style=standard", "destination[]=tokyo&days=7&style=standard", "destination[constructor]=x&days=7&style=standard"]) ok("odd form", (await req("POST", "/budgets", s + "&csrf=" + A2.k, A2.c)).s === 400);
  ok("JSON body refused", (await req("POST", "/budgets", JSON.stringify({ ...good, csrf: A2.k }), A2.c, { "content-type": "application/json" })).s === 403);
  ok("bad values changed nothing", JSON.stringify(await rows()) === before);
  // XSS, SQLi and unusual names
  const names = ["<script>alert(1)</script>", "\"><img src=x onerror=alert(1)>", "' OR '1'='1", "'); DROP TABLE budgets;-- ", "${7*7} $& $1 {{7*7}}", "\u{1F30D}".repeat(60), "</title><script>x</script>", "evil\u202Egnp.exe", "a\u0000b\r\nc"];
  for (const n of names) {
    ok("odd name saves", (await req("POST", "/budgets", { ...good, name: n, csrf: A2.k }, A2.c)).s === 303);
    const want = n.replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, "").trim(); const row = (await rows()).find(x => x.name === want);
    const page = row ? (await req("GET", "/budgets/" + row.id, undefined, A2.c)).t + (await req("GET", "/budgets", undefined, A2.c)).t : "";
    ok("stored exactly, shown escaped " + n.slice(0, 20), row && !page.includes("<script>alert") && !page.includes("<img src=x") && !page.includes("<script>x"), row ? "" : "no row");
  }
  for (const n of ["\u200B", "\u2060\u200D", "\uFE0F"]) { await req("POST", "/budgets", { ...good, name: n, csrf: A2.k }, A2.c); ok("invisible name", !(await rows()).some(x => x.name === n)); }
  { const n = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467} trip"; await req("POST", "/budgets", { ...good, name: n, csrf: A2.k }, A2.c); ok("family emoji kept", (await rows()).some(x => x.name === n)); }
  ok("blank name gets default", (await req("POST", "/budgets", { ...good, name: "  ", csrf: A2.k }, A2.c)).s === 303 && (await rows()).some(x => x.name === "Tokyo, Japan"));
  for (const u of ["' OR 1=1 -- ", "alice'-- ", "alice' #", "\" OR \"\"=\""]) ok("SQLi login " + u, (await req("POST", "/login", { username: u, password: PW })).s === 401);
  // limit, delete
  for (let i = 0; i < 60; i++) await req("POST", "/budgets", { ...good, csrf: A2.k }, A2.c);
  const mine = (await rows()).filter(x => x.user_id === alice.id).length; ok("max 50", mine === 50, mine);
  ok("limit message", (await req("POST", "/budgets", { ...good, csrf: A2.k }, A2.c)).s === 409); ok("bob not limited", (await req("POST", "/budgets", { ...good, csrf: Bb.k }, Bb.c)).s === 303);
  r = await req("POST", "/budgets/" + id + "/delete", { csrf: A2.k }, A2.c); ok("delete own", r.s === 303 && !(await rows()).some(x => x.id === id));
  ok("deleted is 404", (await req("GET", "/budgets/" + id, undefined, A2.c)).s === 404);
  ok("GET delete does nothing", (await req("GET", "/budgets/" + (await rows())[0].id + "/delete", undefined, A2.c)).s === 404 && (await rows()).length === 50);
  // cookies
  const sid = A2.c; for (const c of [sid.slice(0, -2) + "zz", sid.replace(/s%3A./, "s%3AZ"), "roamlo.sid=1", "roamlo.sid=s%3Aadmin.x", "roamlo.sid=s%3A" + "a".repeat(32)]) ok("edited cookie", (await req("GET", "/budgets", undefined, c)).s === 401);
  clock(2.5); ok("expired session", (await req("GET", "/budgets", undefined, A2.c)).s === 401); clock(0);
  // headers, files
  for (const p of ["/index.html", "/budgets", "/me", "/login.html", "/style.css", "/nope"]) { const x = await req("GET", p); ok("headers " + p, (/frame-ancestors 'none'/.test(x.h.get("content-security-policy"))) && x.h.get("x-content-type-options") === "nosniff" && !x.h.get("x-powered-by")); }
  for (const p of ["/.env", "/server.js", "/setup.js", "/setup.sql", "/../.env", "/..%2f.env", "/%2e%2e/.env", "/..%5c.env", "/package.json", "/budgetRoutes.js"]) { const x = await req("GET", p); ok("private file " + p, x.s >= 400 && !/DBPASS/.test(x.t), x.s); }
  // only this computer
  const lan = Object.values(os.networkInterfaces()).flat().filter(x => x.family === "IPv4" && !x.internal).map(x => x.address);
  for (const a of lan) ok("not reachable via " + a.replace(/\d+$/, "x"), await new Promise(res => { const s = net.connect({ host: a, port: PORT, timeout: 1500 }); s.on("connect", () => { s.destroy(); res(false); }); s.on("error", () => res(true)); s.on("timeout", () => { s.destroy(); res(true); }); }));
  console.log("network addresses checked:", lan.length);
  // host check (fetch cannot set Host, so use http)
  const http = require("http"); const host = (h, m = "GET", p = "/me") => new Promise(res => { const q = http.request({ host: "127.0.0.1", port: PORT, path: p, method: m, headers: { host: h, origin: "http://" + h } }, r => { r.resume(); res(r.statusCode); }); q.end(); });
  for (const h of ["evil.example:" + PORT, "localhost", "localhost:9999", "localhost:" + PORT + ".evil", "evil@localhost:" + PORT]) for (const [m, p] of [["GET", "/index.html"], ["POST", "/register"]]) ok("rebind host " + h, (await host(h, m, p)) === 421);
  ok("own hosts work", (await host("localhost:" + PORT)) === 200 && (await host("127.0.0.1:" + PORT)) === 200);
  ok("broken link is 400", (await req("GET", "/budgets/%ff", undefined, Bb.c)).s === 400); ok("huge form is 413", (await req("POST", "/budgets", "name=" + "a".repeat(200000), Bb.c)).s === 413);
  // register page keeps what was typed, safely
  for (const u of ["keepme", "\"><script>alert(1)</script>", "$& $1 $` x", "a\" onfocus=\"x"]) {
    const x = await req("POST", "/register", { username: u, email: "kept@x.co", password: "short" }), m = x.t.match(/name="username" value="([^"]*)"/);
    ok("kept username is safe: " + u.slice(0, 18), x.s === 400 && m && m[1] === u.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;") && !x.t.includes("<script>alert") && x.t.includes('value="kept@x.co"') && !x.t.includes('value="short"') && /role="alert"/.test(x.t), x.s);
  }
  { const x = await req("POST", "/register", { username: "alice", email: "e@x.co", password: PW }); ok("taken username", x.s === 409 && /already taken/.test(x.t) && x.t.includes('value="alice"') && !x.t.includes(PW)); }
  // page not found
  for (const p of ["/nope", "/budgets.html", "/admin", "/<script>alert(1)</script>"]) { const x = await req("GET", p); ok("not found " + p, x.s === 404 && /Page not found/.test(x.t) && !x.t.includes("<script>alert")); }
  // exchange rates
  const rate = async () => JSON.parse((await req("GET", "/rates")).t); const asked = () => Number(fs.readFileSync(path.join(FOLDER, "asked.txt"), "utf8"));
  const fresh = async mode => { put("rates.txt", mode); await stop(); await start(); return rate(); };
  let v = await rate(); ok("live rates, oldest date shown", v.live && v.source === "Frankfurter" && v.rates.JPY === 159.64 && v.date === new Date(Date.now() - 86400000).toISOString().slice(0, 10) && Object.keys(v.rates).length === 4);
  await Promise.all(Array.from({ length: 30 }, rate)); ok("service asked once for many visitors", asked() === 1, asked());
  clock(7); put("rates.txt", "nonsense"); await rate(); await sleep(300); v = await rate(); ok("nonsense rates refused, last good kept", v.live && v.rates.JPY === 159.64 && !JSON.stringify(v).includes("<"));
  clock(8); put("rates.txt", "backup"); await rate(); await sleep(300); v = await rate(); ok("backup service used", v.source === "Rates By Exchange Rate API" && v.rates.JPY === 160 && v.label === "");
  put("rates.txt", "down"); clock(24 * 9); await rate(); await sleep(300); v = await rate(); ok("rates over a week old are not called live", !v.live && v.rates.JPY === 151.5); clock(0);
  v = await fresh("down"); ok("both down: sample rates", !v.live && v.rates.JPY === 151.5 && v.sourceUrl === "");
  { const n = asked(); await rate(); await rate(); ok("waits before trying again", asked() === n); }
  for (const mode of ["nonsense", "old", "baddate", "huge"]) { v = await fresh(mode); ok("refused: " + mode, !v.live); }
  ok("provider text cannot add log lines", !/^fake log line/m.test(log)); v = await fresh("good"); ok("works again", v.live);
  for (const h of [{ "sec-fetch-site": "cross-site" }, { origin: "https://evil.example" }]) ok("rates not for other sites", (await req("GET", "/rates", undefined, undefined, h)).s === 403);
  // many saves at the same moment, with one place left
  { const L = await login("carol"); await root.query("DELETE FROM roamlo.budgets WHERE user_id = (SELECT id FROM roamlo.users WHERE username = 'carol')"); for (let i = 0; i < 49; i++) await req("POST", "/budgets", { ...good, csrf: L.k }, L.c);
    const many = (await Promise.all(Array.from({ length: 12 }, () => req("POST", "/budgets", { ...good, csrf: L.k }, L.c)))).map(x => x.s); const [[n]] = await root.query("SELECT COUNT(*) AS n FROM roamlo.budgets b JOIN roamlo.users u ON u.id = b.user_id WHERE u.username = 'carol'");
    ok("12 saves at once keep the limit, no errors", n.n === 50 && many.filter(x => x === 303).length === 1 && !many.includes(500), n.n + ": " + many.join()); }
  // MySQL drops every connection
  { const L = await login("carol"); const [list] = await root.query("SELECT id FROM information_schema.processlist WHERE user = 'roamlo_app'"); for (const p of list) await root.query("KILL " + p.id); await sleep(500);
    ok("had connections to drop", list.length > 0); await req("GET", "/budgets", undefined, L.c); ok("works again after MySQL drops connections", (await req("GET", "/budgets", undefined, L.c)).s === 200); }
  // sign-up limit
  await stop(); await start(); { const tries = []; for (let i = 0; i < 32; i++) tries.push((await req("POST", "/register", { username: "alice", email: "e@x.co", password: PW })).s); ok("name checking is limited", tries.filter(x => x === 409).length === 30 && tries[31] === 429, tries.length); }
  await stop(); await start(); for (let i = 0; i < 15; i++) await req("POST", "/register", { username: "alice", email: "e@x.co", password: PW }); const made = []; for (let i = 0; i < 12; i++) made.push((await req("POST", "/register", { username: "many" + i, email: "e@x.co", password: PW }, undefined, { "x-forwarded-for": "8.8.8." + i })).s);
  ok("10 sign-ups an hour, fake address header ignored", made.filter(x => x === 200).length === 10 && made[11] === 429, made.join()); clock(1.1); ok("sign-up works after an hour", (await req("POST", "/register", { username: "later", email: "e@x.co", password: PW })).s === 200); clock(0);
  // login limits
  await stop(); await start();
  const codes = []; for (let i = 0; i < 6; i++) codes.push((await req("POST", "/login", { username: ["carol", "CAROL", "Carol ", "c\u00e0rol", "carol", "carol"][i], password: "wrong" })).s);
  ok("5 tries then 429, spelling tricks share count", codes.join() === "401,401,401,401,401,429", codes.join());
  ok("right password waits too", (await login("carol")).r.s === 429); ok("other account fine", (await login("bob")).r.s === 200);
  clock(0.3); ok("works after 15 min", (await login("carol")).r.s === 200); clock(0);
  await stop(); await start();
  const par = await Promise.all(Array.from({ length: 20 }, () => req("POST", "/login", { username: "carol", password: "wrong" }))); ok("20 at once: only 5 checked", par.filter(x => x.s === 401).length === 5, par.map(x => x.s).join());
  await stop(); await start();
  const spray = []; for (let i = 0; i < 33; i++) spray.push((await req("POST", "/login", { username: "nobody" + i, password: "wrong" }, undefined, { "x-forwarded-for": "9.9.9." + i })).s);
  ok("30 per address, fake IP header ignored", spray.filter(s => s === 401).length === 30 && spray[32] === 429, spray.filter(s => s === 401).length);
  await stop(); await start();
  const time = async u => { const t = []; for (let i = 0; i < 4; i++) { const s = performance.now(); await req("POST", "/login", { username: u + (u === "ghost" ? i : ""), password: "wrong" }); t.push(performance.now() - s); } return t.sort((a, b) => a - b)[1]; };
  const t1 = await time("carol"), t2 = await time("ghost"); ok("unknown user takes as long", Math.abs(t1 - t2) < Math.max(t1, t2) * 0.4, t1.toFixed(0) + "ms " + t2.toFixed(0) + "ms");
  // database user
  const env = Object.fromEntries(fs.readFileSync(APP + "/.env", "utf8").trim().split("\n").map(l => l.split("=")));
  const app = await mysql.createConnection({ host: "localhost", port: DBPORT, user: "roamlo_app", password: env.DBPASS });
  ok("server used limited user", !/root user/.test(log) && /Connected to the roamlo/.test(log));
  for (const q of ["DROP TABLE roamlo.budgets", "DELETE FROM roamlo.users", "UPDATE roamlo.users SET username='x'", "SELECT user FROM mysql.user", "CREATE DATABASE evil", "SELECT * FROM private.secret", "SELECT LOAD_FILE('C:/Windows/win.ini') IS NOT NULL AS x", "CREATE USER z"]) { let d = true; try { const [v] = await app.query(q); d = /LOAD_FILE/.test(q) && v[0].x === 0; } catch {} ok("db user cannot: " + q.slice(0, 40), d); }
  ok("no stack traces shown, server alive", (await req("GET", "/me")).s === 200);
  await app.end(); await root.query("DELETE FROM roamlo.users"); ok("deleting users deletes budgets", (await rows()).length === 0); await root.end(); await stop();
  console.log(pass + " passed, " + fail + " failed");
  process.exitCode = fail ? 1 : 0;
})().catch(e => { console.error(e); if (srv) srv.kill(); process.exit(1); });
