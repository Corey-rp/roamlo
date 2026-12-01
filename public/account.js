// Shows who is logged in: swaps the "Log in" link in the navigation for a name and a Log out button

// 1. Ask the server whether this visitor is logged in, then update the navigation
function updateAccountNav() {
  var loginLink = document.querySelector(".login-link");
  var accountBox = document.querySelector(".account-box");
  var accountName = document.querySelector(".account-name");

  fetch("/me")
    .then(function (response) {
      // Anything other than a success code counts as a problem
      if (!response.ok) {
        throw new Error("Could not check the login status");
      }
      return response.json();
    })
    .then(function (account) {
      // textContent (not innerHTML) so a username can never run as code
      accountName.textContent = account.loggedIn ? "Logged in as " + account.username : "";

      // Show one or the other: the Log in link, or the name with the Log out button
      loginLink.hidden = account.loggedIn;
      accountBox.hidden = !account.loggedIn;
    })
    .catch(function () {
      // The server could not be reached, so leave the navigation as it is
    });
}

// 2. Check when the page loads
document.addEventListener("DOMContentLoaded", updateAccountNav);

// 3. Check again if the browser's Back button shows a saved copy of the page
window.addEventListener("pageshow", function (event) {
  if (event.persisted) {
    updateAccountNav();
  }
});
