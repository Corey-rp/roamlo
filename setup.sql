-- RoamLo database setup
-- npm run setup runs this file and also makes the limited MySQL user, so there is no need to run it by hand

-- Create the database if it does not exist yet, then switch to it
CREATE DATABASE IF NOT EXISTS roamlo;
USE roamlo;

-- Table that stores one row per registered user
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,           -- unique number for each user
  username VARCHAR(50) NOT NULL UNIQUE,        -- login name, no two users can share one
  email VARCHAR(255) NOT NULL,                 -- e-mail address from the register form
  password_hash CHAR(128) NOT NULL,            -- pbkdf2 sha512 hash, 64 bytes as hex
  salt CHAR(32) NOT NULL,                      -- random 16-byte salt for this user, as hex
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP  -- when the account was made
);

-- Table that stores saved trip budgets. The cost is not stored, the server works it out.
CREATE TABLE IF NOT EXISTS budgets (
  id CHAR(36) PRIMARY KEY,                     -- random UUID, so IDs cannot be guessed
  user_id INT NOT NULL,                        -- the owner
  name VARCHAR(60) NOT NULL,                   -- name shown in the list
  destination VARCHAR(20) NOT NULL,            -- a destination key from budgetMath.js
  days TINYINT UNSIGNED NOT NULL,              -- 1 to 60
  style VARCHAR(10) NOT NULL,                  -- a spending style key from budgetMath.js
  stay VARCHAR(200) NULL,                      -- their own lodging as JSON (checked by the server), or NULL for our estimate
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,   -- when it was saved
  INDEX (user_id),                             -- makes finding one person's budgets fast
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE   -- deleting a user deletes their budgets
) DEFAULT CHARSET=utf8mb4;                     -- allows emoji and every language

-- Table that stores what was really spent on a saved budget, for the trip tracker.
-- The owner is found through the budget, so an expense can never belong to a different person.
CREATE TABLE IF NOT EXISTS expenses (
  id CHAR(36) PRIMARY KEY,                     -- random UUID, so IDs cannot be guessed
  budget_id CHAR(36) NOT NULL,                 -- the saved budget it belongs to
  category VARCHAR(20) NOT NULL,               -- a category key from budgetMath.js
  amount DECIMAL(12,2) NOT NULL,               -- what was typed, in the currency below
  currency CHAR(3) NOT NULL,                   -- for example JPY
  usd DECIMAL(12,2) NOT NULL,                  -- the same amount in U.S. dollars on the day it was added
  spent_on DATE NOT NULL,                      -- the day it was spent
  note VARCHAR(80) NOT NULL,                   -- can be empty
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,   -- when it was added
  INDEX (budget_id),                           -- makes finding one trip's expenses fast
  FOREIGN KEY (budget_id) REFERENCES budgets(id) ON DELETE CASCADE   -- deleting a budget deletes its expenses
) DEFAULT CHARSET=utf8mb4;                     -- allows emoji and every language
