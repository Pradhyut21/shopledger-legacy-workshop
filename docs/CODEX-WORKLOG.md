# Codex work log

The [invoice-only branch](https://github.com/Pradhyut21/shopledger-legacy-workshop/tree/fix/shop-workshop) is the primary workshop entry. [PR #2](https://github.com/Pradhyut21/shopledger-legacy-workshop/pull/2) records the patch that was merged into `workshop-base`. The [hardening branch](https://github.com/Pradhyut21/shopledger-legacy-workshop/tree/codex/shopledger-hardening) records later changes.

## Workshop ticket #1

The first request asked for “Only the winners you choose” and “first reaserch and start building”. Codex reviewed Devpost winners and the actual workshop starter, then chose the invoice ticket from the three provided. The initial test run confirmed that checkout and printed invoices used different GST and discount calculations. These lines are excerpted from the captured `node --test` output before the fix.

```text
not ok 2 - invoice matches the checkout tax, discount and total for order 1002
not ok 4 - invoice preserves the SAVE10 cap before calculating tax
not ok 5 - invoice uses the checkout HSN slabs and respects a stored zero rate
# tests 5
# pass 2
# fail 3
```

For #1002, the failure showed an actual total of ₹1,083.24 against an expected ₹963.90, with GST of ₹183.60 against ₹45.90. Codex changed the invoice renderer to call checkout pricing. The instruction to “ask help from many ai” prompted separate AI passes on judging, demo flow and correctness. The correctness pass suggested a case where the total matches but GST differs. Codex added a one-paise regression to check that the audit still flags that case.

The packaged replay runs the final six assertions on both versions. The original version failed four and the patched version passed all six. The same replay captured the actual reconciliation endpoints and checked that `data/db.json` was byte-for-byte identical in both checkouts.

```text
Baseline tests: 2 passed, 4 failed as expected.
Reconciliation endpoint: 7/8 mismatches; invoice #1002: ₹1083.24
Reconciliation endpoint: 0/8 mismatches; invoice #1002: ₹963.90
```

The [narrow PR diff](https://github.com/Pradhyut21/shopledger-legacy-workshop/pull/2/files) shows the checkout pricing call, six tests and architecture diagram. In its checkout, run `node --test`. The separate build kit contains `workshop/replay_workshop.py` and the captured audit exports.

## Replay the follow-up test history

The follow-up review proposed `"test": "node --test test/*.test.js"` and identified the remaining stock, settlement and date bugs. Codex changed the npm entry point, added assertions before changing the behavior, and recorded both states.

| Commit or state | Captured `npm test` result |
| --- | --- |
| [`65c97a2`](https://github.com/Pradhyut21/shopledger-legacy-workshop/commit/65c97a2) | (11 tests) 6 passed, 5 failed. Failures cover exact-stock sale, physical restocking, Khata payment, date sorting and pending revenue. |
| [`a61f849`](https://github.com/Pradhyut21/shopledger-legacy-workshop/commit/a61f849) | (17 tests) 17 passed, 0 failed. Adds HTTP and frontend checks, including cross-process write contention. |

Use `git log --oneline` in the hardened ZIP to find these commits. To replay the failing stage, check out `65c97a2` in a disposable clone and run `npm test`. Switch back to `codex/shopledger-hardening`, then run `npm ci` and `npm test` for the passing stage.
