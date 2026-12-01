# RoamLo

A travel budget class website with a login and registration system (Node.js, Express and MySQL).

## Run it locally

1. **Install the packages:**
   ```powershell
   npm install
   ```
2. **Set up MySQL** (one time). It asks for your MySQL root password, then creates the tables, a limited MySQL user, and a private `.env` file:
   ```powershell
   npm run setup
   ```
3. **Start the server:**
   ```powershell
   npm start
   ```
4. Open http://localhost:3000/register.html to make an account, then log in at http://localhost:3000/login.html.

If MySQL is not running when the server starts, the pages still load but register and login show an error page. Start MySQL, then restart the server with `npm start`.

## Files

- `server.js` handles `/register`, `/login`, `/logout` and `/me` (who is logged in).
- Logins last 2 hours and are kept in memory, so restarting the server logs everyone out.
- `passwordRules.js` holds the rules for new passwords.
- `budgetRoutes.js` handles saved budgets. Every query checks the owner from the session.
- `security.js` holds the page headers, form protection and login limits.
- `setup.js` does the one-time MySQL setup.
- `public/budgetMath.js` holds the sample costs and math, and `public/budget.js` runs the calculator.
- `setup.sql` creates the database tables.
- `public/` holds the website (HTML, CSS, JavaScript and images).

Photo on the login and register pages by [paws and prints](https://unsplash.com/@paws_and_prints) on [Unsplash](https://unsplash.com/photos/turquoise-ocean-meets-a-lush-green-coastline-with-sandy-beaches-8_nE3qRtNGc).
