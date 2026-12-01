// Quick checks of the password rules and the budget math. Run with: npm test

const test = require("node:test");
const assert = require("node:assert");
const math = require("../public/budgetMath");
const { passwordProblem } = require("../passwordRules");

test("standard style matches the sample table", () => {
  const expected = { tokyo: [11000, 73], seoul: [85000, 62], amsterdam: [95, 102], santodomingo: [3700, 63] };
  for (const [place, [local, usd]] of Object.entries(expected)) {
    const budget = math.calculateBudget(place, "standard", 1);
    assert.deepStrictEqual([budget.dailyLocal, budget.dailyUsd], [local, usd], place);
  }
});

test("every budget adds up", () => {
  for (const place of Object.keys(math.destinations)) {
    for (const style of Object.keys(math.styles)) {
      for (let days = math.minDays; days <= math.maxDays; days++) {
        const budget = math.calculateBudget(place, style, days);
        const sum = key => budget.rows.reduce((total, row) => total + row[key], 0);
        assert.strictEqual(sum("tripUsd"), budget.tripUsd);
        assert.strictEqual(sum("tripLocal"), budget.tripLocal);
        assert.strictEqual(budget.dailyUsd * days, budget.tripUsd);
      }
    }
  }
});

test("only choices on the lists are allowed", () => {
  assert.ok(math.isValidChoice("tokyo", "saver", 1));
  for (const bad of ["constructor", "__proto__", "toString", "", "Tokyo"]) {
    assert.ok(!math.isValidChoice(bad, "saver", 1), bad);
    assert.ok(!math.isValidChoice("tokyo", bad, 1), bad);
  }
  for (const days of [0, 61, 1.5, NaN, "7"]) {
    assert.ok(!math.isValidChoice("tokyo", "saver", days), String(days));
  }
});

test("weak passwords are refused", () => {
  const weak = ["short1!", "123456789", "1234567890", "0987654321", "Password123!", "QWERTYUIOP", "poiuytrewq",
    "aaaaaaaaaaaa", "abababababab", "abcdefghij", "my-joe-rocks", "XJOSEPHx12345", "x".repeat(60) + "abcdefg".repeat(20)];
  for (const password of weak) {
    assert.notStrictEqual(passwordProblem(password, "joe", "joseph@x.co"), "", password);
  }
});

test("good passwords are allowed", () => {
  for (const password of ["lemon kayak 42", "correct horse battery", "Tr0ub4dor&3xyz", "  spaced  out  ", "été à la plage"]) {
    assert.strictEqual(passwordProblem(password, "goodq", "zz@x.co"), "", password);
  }
});
