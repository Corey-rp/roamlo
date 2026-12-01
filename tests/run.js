// Runs the security tests against a temporary copy of the site and a temporary MySQL server.
// Your real database, accounts and .env file are never touched. Run with: npm test

const { spawn, spawnSync } = require("child_process");
const crypt = require("crypto");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const mysql = require("mysql2/promise");

const project = path.join(__dirname, "..");
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// Finds the MySQL server program (set MYSQLD if yours is somewhere else)
function findMysqld() {
  if (process.env.MYSQLD) {
    return process.env.MYSQLD;
  }
  const base = "C:\\Program Files\\MySQL";
  if (fs.existsSync(base)) {
    for (const name of fs.readdirSync(base).sort().reverse()) {
      const program = path.join(base, name, "bin", "mysqld.exe");
      if (fs.existsSync(program)) {
        return program;
      }
    }
  }
  return spawnSync("mysqld", ["--version"]).status === 0 ? "mysqld" : "";
}

// A port nothing else is using
function freePort() {
  return new Promise(resolve => {
    const server = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function run() {
  const mysqld = findMysqld();
  if (!mysqld) {
    console.log("Security tests skipped: MySQL was not found. Set MYSQLD to the full path of mysqld.");
    process.exitCode = 1;   // skipped is not the same as passed
    return;
  }

  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "roamlo-test-"));
  const app = path.join(folder, "app");
  let database;

  // Stops a program and everything it started
  const stopAll = pid => process.platform === "win32"
    ? spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" })
    : process.kill(pid);

  // Ctrl+C still stops the temporary MySQL
  process.on("SIGINT", () => {
    if (database) {
      database.kill();
    }
    console.log("Stopped. You can delete " + folder);
    process.exit(1);
  });

  try {
    // 1. Copy the site (never .env) and share the installed packages
    fs.mkdirSync(app);
    for (const name of fs.readdirSync(project)) {
      if (/\.(js|json|sql)$/.test(name) || name === "public") {
        fs.cpSync(path.join(project, name), path.join(app, name), { recursive: true });
      }
    }
    fs.symlinkSync(path.join(project, "node_modules"), path.join(app, "node_modules"), "junction");

    // 2. Start an empty MySQL that only this computer can reach
    const data = path.join(folder, "data");
    const port = await freePort();
    const made = spawnSync(mysqld, ["--no-defaults", "--initialize-insecure", "--datadir=" + data]);
    if (made.status !== 0) {
      throw new Error("Could not make a temporary MySQL: " + made.stderr);
    }
    database = spawn(mysqld, ["--no-defaults", "--datadir=" + data, "--port=" + port, "--bind-address=127.0.0.1", "--mysqlx=OFF", "--no-monitor",
      "--socket=" + path.join(folder, "mysql.sock")], { stdio: "ignore" });

    // 3. Wait for it, then give its root user a random password
    const rootPass = crypt.randomBytes(12).toString("hex");
    for (let tries = 0; ; tries++) {
      try {
        const conn = await mysql.createConnection({ host: "127.0.0.1", port, user: "root" });
        await conn.query("ALTER USER 'root'@'localhost' IDENTIFIED BY ?", [rootPass]);
        await conn.query("CREATE DATABASE private");
        await conn.query("CREATE TABLE private.secret (a INT)");
        await conn.end();
        break;
      } catch (err) {
        if (tries > 60) {
          throw err;
        }
        await wait(500);
      }
    }

    // 4. Run the real setup, then the tests
    const clean = { ...process.env };
    delete clean.DBPASS;
    delete clean.SESSION_SECRET;
    delete clean.SITE_HOST;
    const env = { ...clean, DBPORT: String(port), TEST_FOLDER: folder, TEST_ROOTPASS: rootPass, TEST_PORT: String(await freePort()) };
    const setup = spawnSync(process.execPath, ["setup.js"], { cwd: app, env: { ...env, ROOTPASS: rootPass }, encoding: "utf8" });
    if (setup.status !== 0) {
      throw new Error("Setup did not work: " + setup.stdout + setup.stderr);
    }
    delete env.ROOTPASS;
    process.exitCode = await new Promise(resolve => {
      const tests = spawn(process.execPath, [path.join(__dirname, "security.js")], { cwd: project, env, stdio: "inherit" });
      const limit = setTimeout(() => {
        console.log("The tests took too long and were stopped.");
        stopAll(tests.pid);
      }, 5 * 60 * 1000);
      tests.on("exit", code => {
        clearTimeout(limit);
        resolve(code === 0 ? 0 : 1);
      });
    });
  } finally {
    // 5. Stop MySQL and delete everything temporary
    if (database) {
      database.kill();
      await wait(1500);
    }
    fs.rmSync(path.join(app, "node_modules"), { force: true, recursive: false, maxRetries: 3 });
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
}

run().catch(err => {
  console.log("Tests stopped: " + err.message);
  process.exitCode = 1;
});
