# Codex work log

## Prompts and decisions

| Stage | Prompt or direction | Result |
| --- | --- | --- |
| Read the starter | Explain the app and trace checkout, printed invoices, and GST audit as a read-only pass. Map every router and module. | Identified that the invoice renderer and audit used a separate pricing calculation and prepared the workshop architecture image. |
| Pin ticket 1 | Add a failing order #1002 test against the original calculator. Reuse checkout pricing for GST and coupon caps. Test with a disposable seed. | Verified the printable invoice and report routes move from 7/8 mismatches to 0/8, with the stored seed untouched. |
| Review independently | Ask separate AI reviewers to examine judging, correctness and demo experience. Make the result independently reproducible. | Added per-order evidence, an unchanged control, a GST-only regression test, and a reproducible workshop replay in the build kit. |
| Address the follow-up review | Make `npm test` runnable, prove the reported regressions before fixing them, and check production entry points. | Ran the five new domain tests against the narrow invoice branch and observed all five fail. Applied the changes and checked the same cases along with HTTP writes and frontend rendering. |

## Replay the follow-up test history

In the included Git checkout, `git log --oneline` shows the workshop fix, the baseline regression commit, the code fixes, and the submission documentation.

| Commit or state | Observed result |
| --- | --- |
| `65c97a2` adds the first five follow-up tests against the original behavior | `npm test` ran 11 tests. Six passed and five failed. |
| Reviewer follow-up tip | `npm ci` and `npm test` run 17 tests. All pass. The HTTP tests use a disposable JSON file and verify checkout, stock restoration, settlement, date validation, admin export and cross-process write contention. |

The browser rendering test uses harmless marked-up text and checks that the rendered output encodes it. No contest scoring weights or submission counts were used in this work log. The organizer's public page describes the top-three prize contest and the workshop's five checkpoints. [GeeksforGeeks event](https://www.geeksforgeeks.org/build-with-codex/)
