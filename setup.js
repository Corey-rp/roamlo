// One-time setup: creates the tables and a limited MySQL user for the website.
// Run with: npm run setup   It asks for your MySQL root password and is safe to run again.

const fs = require("fs");
const path = require("path");
const readline = require("readline");
const { Writable } = require("stream");
const crypt = require("crypto");
const mysql = require("mysql2/promise");

const envFile = path.join(__dirname, ".env");   // private settings, never uploaded (see .gitignore)

// The website's MySQL user may only do these things, and only in these three tables
const grants = [
  "GRANT SELECT, INSERT ON roamlo.users TO",
  "GRANT SELECT, INSERT, UPDATE, DELETE ON roamlo.budgets TO",
  "GRANT SELECT, INSERT, DELETE ON roamlo.expenses TO"
];

// Asks for the root password without showing it or saving it in the terminal history
function askRootPassword() {
  return new Promise((resolve, reject) => {
    process.stdout.write("MySQL root password (typing is hidden): ");
    const hidden = new Writable({ write(chunk, encoding, done) { done(); } });   // throws away what would be shown
    const prompt = readline.createInterface({ input: process.stdin, output: hidden, terminal: true });
    let answered = false;
    prompt.question("", answer => {
      answered = true;
      prompt.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    prompt.on("close", () => {
      if (!answered) {
        reject(new Error("Stopped, nothing was changed."));
      }
    });
  });
}

// Reuses a setting made by an earlier setup, or makes a new random one
function keepOrCreate(value, bytes) {
  return /^[0-9a-f]{32,}$/.test(value || "") ? value : crypt.randomBytes(bytes).toString("hex");
}

async function setup() {
  // The root password is only used here, not by the website
  const rootPass = process.env.ROOTPASS || await askRootPassword();
  const conn = await mysql.createConnection({
    host: "localhost",
    port: Number(process.env.DBPORT) || 3306,
    user: "root",
    password: rootPass,
    multipleStatements: true   // setup.sql has several statements
  });

  try {
    // 1. Create the database and tables
    await conn.query(fs.readFileSync(path.join(__dirname, "setup.sql"), "utf8"));

    // Databases made before saved lodging existed get the new column (CREATE TABLE IF NOT EXISTS skips old tables)
    const [columns] = await conn.query(
      "SELECT COUNT(*) AS found FROM information_schema.columns WHERE table_schema = 'roamlo' AND table_name = 'budgets' AND column_name = 'stay'"
    );
    if (columns[0].found === 0) {
      await conn.query("ALTER TABLE roamlo.budgets ADD COLUMN stay VARCHAR(200) NULL AFTER style");
    }

    // 2. Reuse the saved password, or make a random one nobody has to remember
    const dbPass = keepOrCreate(process.env.DBPASS, 24);
    const secret = keepOrCreate(process.env.SESSION_SECRET, 32);

    // 3. Start the limited user over, so it has only what is listed above
    for (const host of ["localhost", "127.0.0.1"]) {
      const user = ["roamlo_app", host];
      await conn.query("DROP USER IF EXISTS ?@?", user);
      await conn.query("CREATE USER ?@? IDENTIFIED BY ?", [...user, dbPass]);
      for (const grant of grants) {
        await conn.query(grant + " ?@?", user);
      }
    }

    // 4. Save the settings for server.js, keeping any other lines already in the file
    const other = fs.existsSync(envFile)
      ? fs.readFileSync(envFile, "utf8").split(/\r?\n/).filter(line => line && !/^(DBPASS|SESSION_SECRET)=/.test(line))
      : [];
    fs.writeFileSync(envFile, [...other, "DBPASS=" + dbPass, "SESSION_SECRET=" + secret, ""].join("\n"), { mode: 0o600 });
    console.log("Setup finished. Start the site with: npm start");
  } finally {
    await conn.end();
  }
}

setup().catch(err => {
  console.log("Setup failed: " + (err.message || err.code));
  process.exitCode = 1;
});
