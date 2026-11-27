# Rentino code and test reference

Open the [PDF handbook](output/pdf/rentino-handbook.pdf) for worked examples and the coverage method. The [HTML index](output/index.html) links every module, individual test case, and PDF volume. Keep the output directory together for the relative links.

## Behavior and test coverage guide

The [companion guide](output/behavior/index.html) explains what each module controls, reports file and function coverage, and links each measured branch arm to the cases that reached it. Its suite index includes the test tools, setup and assertion descriptions, and links to the existing test code. The [companion PDF](output/pdf/rentino-behavior-guide.pdf) includes the worked examples and the complete module catalog.

Rebuild the companion from a current coverage checkpoint. If source or tests changed, refresh coverage and rebuild the detailed reference before running these commands.

```sh
node comment-unit-tests/code-reference/build-behavior-guide.cjs
python comment-unit-tests/code-reference/build-pdfs.py --volume behavior
```

## Run all unit tests

From the repository root, with the app and backend dependencies installed and the Prisma client generated:

```sh
npm ci --prefix comment-unit-tests
node comment-unit-tests/code-reference/run-tests.cjs
```

The runner discovers standalone suites in the backend and frontend topic folders and runs the four original backend unit specs in the same command. The latest coverage run recorded 802 cases across 76 suites, including one expected failure. Database-dependent end-to-end tests have a separate runner in the backend.

With `--coverage`, Jest prints the location of its saved `jest-result.json` in the terminal. The report uses two-space indentation and one property per line so you can browse the suite and case details.

Run all direct tests linked to one source module:

```sh
node comment-unit-tests/code-reference/run-module.cjs src/lib/api.ts
```

Pass `--observed` to select cases with measured execution in the file. The default selects cases with a direct assertion when available, using observed cases for modules with no direct checks. For files that have neither, the command reports the gap.

## Read the reference

| Location | Contents |
| --- | --- |
| [PDF handbook](output/pdf/rentino-handbook.pdf) | Coverage totals, the runner, and complete code-and-test walkthroughs for API retry, rental booking, rejected session verification, payment settlement, and the blog publication regression. |
| [PDF volumes](output/index.html) | Bookmarked and searchable source and test volumes. They include the full numbered source, line explanations, and case or coverage summaries. |
| `output/modules/<source path>/index.html` | One chapter per source file with line and branch coverage, function ranges, direct test links, observed cases, and every source line. `test-plan.json` beside it powers the module runner. |
| `output/tests/<test suite path>/index.html` | Each suite’s complete test code, including setup and mock code. Every case has a separate `cases/case-N.html` chapter with its own source excerpt, scenario, and execution data. |
| [Coverage by file](output/coverage/files.csv) | Istanbul’s statement, line, function, and branch-arm totals are kept as counts and percentages. Blank coverage fields mean no applicable runtime denominator. |
| [Coverage summary](output/coverage/summary.json) | Machine-readable totals, file counts, and number of expected failures. |
| [Output manifest](output/manifest.json) | Contains the file list, source and test fingerprints, and generated chapter paths. |

The line explanations are based on parsed code, comments, and syntax. The workflow narratives, direct-test associations, and core file summaries are curated. The reference documents reached and unreached code. It records unit evidence for executable behavior, structural assertions, and metadata separately. Type-only files, SQL, Prisma schema, disabled middleware, and CSS do not have a Jest execution percentage.

## Rebuild and resume

The application code and existing tests are inputs. The commands below write within this folder.

```sh
node comment-unit-tests/code-reference/run-tests.cjs --coverage
node comment-unit-tests/code-reference/build-reference.cjs
python comment-unit-tests/code-reference/build-pdfs.py
```

For PDF generation, use Python with the packages in [requirements-pdf.txt](requirements-pdf.txt). The renderer uses the installed Windows fonts or DejaVu TrueType fonts on Linux. In the bundled Codex environment, ReportLab may already be installed and the additional shaping packages can be installed into `.build/pdf-python`.

The source and test code is copied verbatim into the HTML. The PDF wraps wide lines, shapes Persian runs for display, and uses a Unicode escape for supplementary characters or missing glyphs. For exact copy and paste, use the HTML or the repository file.

The report builder rejects coverage when saved source or test fingerprints differ from the checkout. A full successful test run publishes the latest checkpoint. A filtered run leaves that checkpoint in place. Resume from the [progress log](PROGRESS.md) if the session or token budget ends. You can rebuild a single PDF volume by passing `--volume` and its filename stem, or `handbook` for the overview.

```sh
node comment-unit-tests/code-reference/verify-reference.cjs
```
