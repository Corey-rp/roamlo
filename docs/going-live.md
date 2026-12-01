# Going live

Prices checked on the official pages on December 1, 2026. Nothing has been bought or set up.

## Where to host

| | Railway | DigitalOcean | Render |
|---|---|---|---|
| App | Pay for use, Hobby is $5 a month and includes $5 of use | $5 a month (512 MB) | Free with limits, or $7 a month |
| MySQL | Runs as your own service, pay for use | Managed, $15.15 a month plus storage | No managed MySQL found |
| Likely total | About $5 to $15 a month, depends on use | About $22 a month | Not a good fit |
| Backups | You set them up | Included, per a comparison article | Not checked |

Official pages: [Railway](https://docs.railway.com/reference/pricing/plans), [DigitalOcean databases](https://www.digitalocean.com/pricing/managed-databases), [DigitalOcean apps](https://www.digitalocean.com/pricing/app-platform), [Render](https://render.com/pricing)

**Suggestion:** Railway for a class project or a small launch. DigitalOcean once real people depend on it, because its database is looked after for you.
The totals are estimates from list prices, not real bills.

## Must be done first

1. **HTTPS only cookies:** turn on `secure` for the session cookie and `trust proxy` for the host, so logins work and passwords are encrypted on the way.
2. **Lasting sessions:** they are in memory now, so every restart logs everyone out. Keep them in MySQL instead.
3. **Login limits behind a proxy:** the limits use the visitor's address, which needs `trust proxy` set correctly. Set wrong, everyone shares one limit or people can fake their address.
4. **Listen for the host:** the site only answers this computer now (127.0.0.1). It also needs `SITE_HOST` set to the real address.
5. **Database settings:** the server connects to `localhost`. A host gives a different address, and the limited user must allow connections from the app.
6. **Password reset and e-mail checks:** people will forget passwords. This needs an e-mail service.
7. **Backups:** daily, and test that one can be restored.
8. **Privacy page:** say what is stored (username, e-mail, hashed password, budgets) and how to delete an account.

## Nice to have

- A way for people to change their password and delete their account.
- A check that the site is up, with an alert.
- Your own domain name.
- Read the rules for the pictures and the exchange rate sources before making money from the site.
