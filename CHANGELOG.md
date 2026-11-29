# Changelog

## Reviewer follow-up

- Replaced the placeholder `npm test` with the Node.js test runner and added a dependency lockfile for `npm ci`.
- Fixed exact-quantity inventory checks, duplicate-line quantity accounting, and one-time physical restocking on cancellation.
- Fixed decimal settlement handling and overpayment validation, then corrected date comparisons and completed-sales totals.
- Escaped stored values in rendered tables and invoice text, limited new orders to supported statuses, and moved credentials for the optional export to the environment.
- Added exclusive local-file writes, atomic replacement, and a retryable response when two processes contend for the same store. Added domain, HTTP, and frontend rendering tests.

## Workshop invoice ticket

- Reused checkout pricing for invoice totals, discounts, and line GST. The workshop seed goes from seven mismatches to zero.
- Added invoice and audit assertions, including a GST-only discrepancy with a matching invoice total.
