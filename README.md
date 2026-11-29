# ShopLedger

ShopLedger is a legacy Node.js and Express point-of-sale app for a wholesale and retail shop. It handles stock, checkout, customer credit accounts (Khata), and printable GST invoices. The workshop ticket began with seven of eight synthetic invoices disagreeing with checkout. Sharing the checkout pricing calculation reconciles all eight. The follow-up fixes the stock, settlement, date, dashboard, and application-boundary issues found during review.

## Run and test

Use Node.js 22 or newer.

```sh
npm ci
npm test
npm start
```

Open <http://localhost:3000>. The application uses `data/db.json` by default. Before trying checkout, cancellation or settlement, copy the seed to a writable local file and set `SHOPLEDGER_DB_FILE` to that file. The test suite makes its own temporary database. To see the test coverage report, run `node --experimental-test-coverage --test test/*.test.js`.

## What to review

| Try | Expected behavior |
| --- | --- |
| Open GST Audit or print order #1002 | Eight seed invoices match. #1002 totals ₹963.90, including ₹45.90 GST. |
| Check out the last sellable unit and cancel | The exact available quantity can be sold. A cancellation restores physical stock once and preserves wholesale reservations. |
| Settle ₹500 on a ₹1,232.01 Khata balance | A decimal string is recorded as a numeric payment. The balance falls to ₹732.01. Invalid amounts and overpayments leave the ledger unchanged. |
| Filter Order History from 1 January 2022 | December 2021 orders are outside the date range. Orders sort newest first and the bounds are inclusive. |
| Create a pending order | It is visible in operational counts. Only completed orders, including older orders with no status, contribute to dashboard revenue, GST and discounts. |

The order creation API accepts `completed` and `pending`. Cancellation has its own endpoint. The optional admin export is disabled unless `SHOPLEDGER_ADMIN_KEY` is set. A configured export requires the `Authorization: Bearer <key>` header.

On a shared local JSON file, every write holds an exclusive lock through read, validation and atomic replacement. A competing write gets a 503 with `Retry-After: 1`. After a hard process stop, verify every process using that database has stopped before removing a stale `<db-file>.lock`. Existing settlement records are left as recorded. Correcting balances previously written incorrectly requires reconciliation against the original payments.

## Workshop and Codex evidence

- [Workshop invoice PR](https://github.com/Pradhyut21/shopledger-legacy-workshop/pull/2) contains the narrow ticket fix, the initial tests, and the architecture checkpoint.
- [Codex work log and prompts](docs/CODEX-WORKLOG.md) describes the source review, test-first run, fixes and verification.
- [Changelog](CHANGELOG.md) lists the changes. Run `git log --oneline` to see the regression-test and fix commits. The downloadable submission ZIP has a Git checkout with this history.
- [Architecture diagram](docs/shopledger-architecture.svg) maps the browser, Express routes, domain modules and JSON store.
