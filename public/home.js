// Fills in the prices on the landing page from budgetMath.js, so they always match the calculator
// (the numbers typed in index.html are only a backup for when JavaScript is off)

document.addEventListener("DOMContentLoaded", function () {
  // Daily cost of each destination, for example <span data-daily="tokyo">
  document.querySelectorAll("[data-daily]").forEach(function (element) {
    var budget = calculateBudget(element.dataset.daily, "standard", 1);
    element.textContent = formatMoney("$", budget.dailyUsd);
  });

  // One week in Tokyo in each style, for example <dd data-week="saver">
  document.querySelectorAll("[data-week]").forEach(function (element) {
    var budget = calculateBudget("tokyo", element.dataset.week, 7);
    element.textContent = formatMoney("$", budget.tripUsd);
  });
});
