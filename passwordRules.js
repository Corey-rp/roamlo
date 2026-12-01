// Password rules for new RoamLo accounts (used by the /register route in server.js)

// Longer is stronger, and 128 still leaves plenty of room for a whole phrase
const minLength = 10;
const maxLength = 128;

// Words people use most in passwords. The check ignores numbers and symbols,
// so "password" also blocks "Password123!" and "p-a-s-s-w-o-r-d".
const commonWords = new Set([
  "password", "passwords", "passwort", "passw", "pass", "qwerty", "qwertyuiop", "qwertyui",
  "asdfghjkl", "zxcvbnm", "qazwsx", "qazwsxedc", "abc", "abcd", "abcdef", "abcdefgh", "abcdefghij",
  "letmein", "welcome", "admin", "administrator", "login", "iloveyou", "football", "baseball",
  "basketball", "sunshine", "princess", "dragon", "monkey", "superman", "batman", "master",
  "changeme", "trustno", "whatever", "starwars", "pokemon", "roamlo", "travel", "vacation"
]);

// Keyboard and counting runs, checked in both directions
const runs = ["01234567890123456789", "98765432109876543210", "abcdefghijklmnopqrstuvwxyz", "qwertyuiopasdfghjklzxcvbnm"];

// Returns a message explaining the problem, or an empty string when the password is fine
function passwordProblem(password, username, email) {
  // [...password] counts an emoji as one character
  const length = [...password].length;
  const lower = password.toLowerCase();

  // Rule 1: long enough, but not endless
  if (length < minLength) {
    return "Passwords need at least " + minLength + " characters.";
  }
  if (length > maxLength) {
    return "Passwords can be up to " + maxLength + " characters.";
  }

  // Rule 2: not the same few characters over and over, like "aaaaaaaaaa"
  if (new Set(lower).size < 5) {
    return "That password repeats the same few characters. Please mix it up.";
  }

  // Rule 3: not one common word with numbers or symbols around it, and not a simple run
  const lettersOnly = lower.replace(/[^a-z]/g, "");
  const backwards = [...lower].reverse().join("");
  const isRun = runs.some(run => run.includes(lower) || run.includes(backwards));
  if (commonWords.has(lettersOnly) || isRun) {
    return "That password is too easy to guess. Try a few unrelated words.";
  }

  // Rule 4: does not contain the username or the first part of the e-mail
  // (names under 3 characters are skipped because they appear inside many words)
  const personal = [username, email.split("@")[0]].map(part => part.toLowerCase());
  if (personal.some(part => part.length >= 3 && lower.includes(part))) {
    return "Passwords cannot contain your username or e-mail name.";
  }

  return "";
}

module.exports = { passwordProblem };
