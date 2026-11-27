# Code reference progress

## Scope

Cover active frontend code in `src/`, the Next.js configuration, backend code in `backend/src/`, and the Prisma seed, schema, migration, and database bootstrap files. Include the standalone unit tests and the four backend unit test files. The disabled middleware is an appendix. Generated dependencies, archives, and course documents are outside this reference.

Coverage code and reports live inside `comment-unit-tests/code-reference/`. The added tests live in topic-specific folders under `comment-unit-tests/backend/` and `comment-unit-tests/frontend/`.

## Checkpoints

- [x] Inventory source and tests.
- [x] Run both unit test collections together and validate per-file and per-case coverage.
- [x] Build separate annotated source, test and support chapters with an index.
- [x] Write the workflow explanations and map direct assertions to source modules.
- [x] Build the PDF handbook and five bookmarked source and test volumes for the original baseline.

## Current snapshot

The latest full run passed 802 cases across 76 suites. That includes 630 new cases in 54 topic-specific suites and the existing Jest expected failure for new blog post publication using an undefined ID. The reference covers 178 source files.

| Metric | Original run | Latest run |
| --- | --- | --- |
| Lines | 2,513 / 3,729 (67.39%) | 3,489 / 3,729 (93.56%) |
| Branch arms | 1,094 / 2,038 (53.68%) | 1,721 / 2,038 (84.44%) |
| Statements | | 3,720 / 3,985 (93.35%) |
| Functions | | 716 / 806 (88.83%) |

The latest raw run is `.build/case-counters-ePY2h4/`, referenced by `.build/latest-coverage.json`. The raw run holds the aggregate Istanbul map, the indented Jest result, and the counter snapshots for each suite. Git may omit these temporary files. Rerun coverage to recreate them if they are unavailable.

The source chapters and independent test-case pages are generated from the JSON model in `.build/reference-model.json`. Workflow prose and direct-test associations live in `tools/subject-notes.cjs`. The detailed explanations for the original standalone cases are read from `../TEST-DOCUMENTATION.md`, and the four original backend test files have case descriptions in `tools/reference-model.cjs`.

The [HTML index](output/index.html) links the separate chapters, PDFs, and coverage reports. The [per-file CSV](output/coverage/files.csv) records the exact denominators and the source chapters identify untaken branch arms by line.

## Resume procedure

1. Read this file and the rebuild instructions in [README.md](README.md).
2. Run `node comment-unit-tests/code-reference/verify-reference.cjs` from the repository root to check the published artifacts. If the coverage checkpoint is missing or stale, run the combined suite with `--coverage` first.
3. Rerun `build-reference.cjs` to refresh the HTML modules and test case pages. Rebuild a PDF with `build-pdfs.py --volume <id>` or rebuild all volumes without that option.
4. If adding coverage, author tests in topic-specific suites. Set the direct source targets and suite purpose in `tools/subject-notes.cjs`. For a suite with mixed targets, use case-name patterns for the association. Measure again and rebuild the reference.

The generated manifest records file hashes and artifact paths. It can be inspected independently of this chat.

## Companion behavior guide

The [behavior guide](output/behavior/index.html) covers all 178 source modules, 802 cases, and 2,038 instrumented branch arms from the current checkpoint. The 63-page companion PDF contains eleven worked examples and the module catalog. Verified all 180 guide pages and their local links, reconciled the arm counts with Istanbul, and checked the PDF bookmarks and page layout. Rebuild commands are in the [README](README.md).

## Coverage expansion

- [x] Record the original baseline of 172 cases, 67.39% lines, and 53.68% branch arms.
- [x] Expand backend service and controller tests for bookings, simulated payments, reviews, gear, posts, categories, users, and auth. The full run passed 363 cases across 33 suites and measured 73.77% lines and 61.13% branch arms.
- [x] Expand frontend API errors and refresh, hooks, booking, authentication, forms, reviews, checkout, provider actions, dashboard routing, and admin gear and category mutations.
- [x] Measure the second expansion batch. The full run passed 548 cases in 51 suites with 84.04% lines (3,134 of 3,729), 83.53% statements, 73.44% functions, and 70.60% branch arms (1,439 of 2,038). The current raw checkpoint is `.build/case-counters-1Xayet/` and the pointer is `.build/latest-coverage.json`.
- [x] Add 172 focused cases for dashboard summaries, payment rendering, navigation, admin blog, rentals and users, pagination, public route fallbacks, and gear and rental DTO validation.
- [x] Measure the third expansion batch. The full run passed 720 cases in 64 suites with 90.48% lines (3,374 of 3,729), 90.11% statements, 83.62% functions, and 82.13% branch arms (1,674 of 2,038). The raw checkpoint is `.build/case-counters-eD2cXo/`.
- [x] Add focused controller, aggregation, checkout, contact form, error route, and keyboard select cases.
- [x] Measure the fourth expansion batch. The full run passed 782 cases in 73 suites with 93.21% lines (3,476 of 3,729), 92.97% statements, 88.33% functions, and 83.90% branch arms (1,710 of 2,038). Raw checkpoint `.build/case-counters-dGpo8o/`.
- [x] Cover guard verification rejection, mixed homepage fallbacks, and malformed catalog responses and sorting. Measure the full 802-case run and regenerate the reference.
- [x] Verify all 178 source chapters, 802 separate case pages, and HTML links. Check bookmarks and render samples from all six PDFs. Exercise the combined runner and targeted runs for admin blog, rental DTOs, and the JWT guard. Compare the 178 source files and 22 original suites against their original fingerprints.

## Remaining coverage

- The latest run leaves 240 executable lines and 317 branch arms uncovered. Catalog filters, customer and provider order rendering, and the gear editor still have untaken branches. Their source chapters list these by line.
- Several async error handlers have tested recovery paths and an untaken early return for a response that rejects after an effect has been cleaned up. The coverage totals include those returns alongside compiled Nest decorator branches and state predicates that the current entry points cannot exercise.
- Static public pages, some UI variants, and framework wiring still have uncovered executable code. The test run uses fake Prisma, fetch responses, and jsdom. Database integration, Next.js routing in a real browser, and live payment flows require their own runtime tests.
