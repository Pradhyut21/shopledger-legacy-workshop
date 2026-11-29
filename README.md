# ShopLedger workshop · GST invoice reconciliation

Order #1002 printed **₹1,083.24** even though checkout billed **₹963.90**. The invoice calculated GST and discounts independently, applying an 18% fallback where the order's HSN lines called for 5% and overlooking checkout coupon rules. [Upstream ticket #1](https://github.com/SampurnR/shopledger-legacy-workshop/issues/1)

The invoice renderer now uses the same pricing calculation as checkout. The printable invoice and GST audit therefore agree with the ledger on all eight synthetic starter orders. The replay went from **7 of 8 mismatches to 0 of 8**, and #1008 stayed at ₹590.00.

## Run the tests

With Node.js 22 or newer, run this from the repository root.

```sh
node --test
```

Six tests cover invoice totals, GST, the coupon cap and a one-paise GST discrepancy where the invoice total still matches. The tests use in-memory fixtures.

[Workshop PR #2](https://github.com/Pradhyut21/shopledger-legacy-workshop/pull/2) records the patch merged into `workshop-base`. The [Codex work log](https://github.com/Pradhyut21/shopledger-legacy-workshop/blob/codex/shopledger-hardening/docs/CODEX-WORKLOG.md) records the failing tests and replay. The [hardening branch](https://github.com/Pradhyut21/shopledger-legacy-workshop/tree/codex/shopledger-hardening) is optional follow-up work.
