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

If MySQL is not running, the pages still load but register and login show an error page. They work again once MySQL is back.

## Files

- `server.js` handles `/register`, `/login`, `/logout` and `/me` (who is logged in).
- Logins last until the browser is closed or the person logs out (a login nobody uses for 24 hours is forgotten). They are kept in memory, so restarting the server logs everyone out.
- `passwordRules.js` holds the rules for new passwords.
- `budgetRoutes.js` handles saved budgets. Every query checks the owner from the session.
- `security.js` holds the page headers, form protection and login limits.
- `trackerRoutes.js` handles the trip tracker, and `accountPages.js` holds what the private pages share.
- `setup.js` does the one-time MySQL setup.
- `public/budgetMath.js` holds the sample costs and math, and `public/budget.js` runs the calculator.
- `public/compare`, `surprise`, `when`, `savings` and `packing` (`.html` and `.js`) are the planning tools. `public/tools.js` and `tools.css` are shared by them.
- `public/climate.js` holds monthly weather made from [Open-Meteo](https://open-meteo.com) data (CC BY 4.0).
- `public/scene.css` is the mountain scene shared by Home and the account pages. `auth.css` and `auth.js` are for the login, register and message pages.
- `setup.sql` creates the database tables.
- `rates.js` gets live exchange rates from [Frankfurter](https://frankfurter.dev), with [ExchangeRate-API](https://www.exchangerate-api.com) as a backup. `public/converter.js` shows them.
- `public/site.css` is the shared look, and `public/home.css` and `public/home.js` are for the landing page.
- `tests/` holds the tests. Run them with `npm test`. They use a temporary MySQL server and never touch your real data.
- `public/` holds the website (HTML, CSS, JavaScript and images).

All pictures were made with AI (OpenAI image generation through the Codex CLI). Each place has a picture in `public/images` (`<place>.jpg`, 1536 px, and `<place>-small.jpg`, 900 px). The landmark pictures show real landmarks, but they are AI images, not photos. The Bali picture copies a well-known photo trick at Lempuyang Temple: the reflection is not real water.
