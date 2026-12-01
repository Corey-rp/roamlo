# Currency APIs

Checked December 1, 2026. Prices change, so check the official page before paying for anything.

## What RoamLo uses now

| | Frankfurter (first choice) | ExchangeRate-API open access (backup) |
|---|---|---|
| Cost | Free, no key | Free, no key |
| Limits | No quotas or monthly caps, per its docs | Rate limited, but once an hour is fine |
| Updates | About daily | Once per day |
| Sources | 112 central banks and other official sources | Not listed on the free docs page |
| Rules | Open source. Each source bank has its own terms | Commercial use and caching allowed, visible link required, no redistribution |
| Covers JPY, KRW, EUR, DOP, MAD, ZAR | Yes, tested | Yes, tested |

Sources: [Frankfurter docs](https://frankfurter.dev/llms.txt), [ExchangeRate-API open access](https://www.exchangerate-api.com/docs/free)

**Why these two:** official sources, no key to leak, no bill, and the backup means one outage does not break the page.

## If RoamLo grows

| Service | Free plan | First paid plan | Good for |
|---|---|---|---|
| [ExchangeRate-API](https://www.exchangerate-api.com/) | 1,500 requests a month, daily | $10 a month: 30,000 requests, hourly | Cheapest upgrade |
| [Open Exchange Rates](https://openexchangerates.org/signup) | 1,000 requests a month, hourly, U.S. dollar base only | $12 a month: 10,000 requests, hourly | Hourly rates from a well known name |
| XE | None found | Reports differ, and range from hundreds of dollars a year upward | Big companies that want the XE brand |

Our server keeps rates for 6 hours, so it makes about 4 requests a day. Even the free plans allow far more than that.

## Not checked

- ExchangeRate-API's free service does not allow redistribution. `/rates` answers only our own pages, but check with them before going live.
- Frankfurter lists the terms of each source bank separately. Read them before RoamLo makes money.
- The XE figures come from comparison articles that disagree, so ask XE for a real price.
