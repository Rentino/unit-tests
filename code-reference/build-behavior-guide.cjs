/* eslint-disable @typescript-eslint/no-require-imports -- The guide builder runs under Node CommonJS. */
const fs = require("node:fs");
const path = require("node:path");
const { reference, build, inventory } = require("./tools/inventory.cjs");
const { readCoverage } = require("./tools/coverage-model.cjs");
const { makeReference } = require("./tools/reference-model.cjs");
const { makeBehaviorGuide } = require("./tools/behavior-model.cjs");

const output = path.join(reference, "output");
const root = "behavior/index.html";
const suitesPage = "behavior/suites.html";
const escape = (text) =>
  String(text ?? "").replace(
    /[&<>"']/g,
    (symbol) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        symbol
      ],
  );
const code = (text) => "<code>" + escape(text) + "</code>";
const encode = (file) => file.split("/").map(encodeURIComponent).join("/");
const modulePage = ({ id }) => "behavior/modules/" + id + ".html";
const list = (rows) =>
  "<ul>" + rows.map((row) => "<li>" + row + "</li>").join("") + "</ul>";
const fraction = (covered, total) => (total ? covered + "/" + total : "N/A");
const metric = (entry) =>
  entry?.total
    ? fraction(entry.covered, entry.total) + " (" + entry.pct.toFixed(2) + "%)"
    : "N/A";

function link(current, target, label) {
  const [file, anchor] = target.split("#");
  const url =
    file === current && anchor
      ? ""
      : encode(path.posix.relative(path.posix.dirname(current), file));
  return (
    '<a href="' +
    url +
    (anchor ? "#" + encodeURIComponent(anchor) : "") +
    '">' +
    escape(label) +
    "</a>"
  );
}

function page(file, title, content) {
  write(
    file,
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      "<title>" +
      escape(title) +
      " | Rentino</title>" +
      '<link rel="stylesheet" href="' +
      encode(path.posix.relative(path.posix.dirname(file), "reference.css")) +
      '">' +
      "<style>table{table-layout:fixed}th,td{overflow-wrap:anywhere}section{scroll-margin-top:1rem}.branch{border-block-start:1px solid var(--line);padding:.7rem 0}.branch h3{margin:.2rem 0}.branch li{margin:.35rem 0}.branch-status{font-weight:600;color:var(--accent)}summary{font-weight:600}main h3{overflow-wrap:anywhere}</style></head><body>" +
      "<header>" +
      link(file, root, "Rentino behavior and test coverage") +
      "</header><main>" +
      content +
      "</main></body></html>\n",
  );
}

function write(file, data) {
  const target = path.join(output, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data, "utf8");
}

function table(headers, rows) {
  return (
    "<table><thead><tr>" +
    headers
      .map((item) => '<th scope="col">' + escape(item) + "</th>")
      .join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (row) =>
          "<tr>" +
          row.map((value) => "<td>" + value + "</td>").join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table>"
  );
}

function metrics(totals) {
  return table(
    ["Lines", "Statements", "Functions", "Branch arms"],
    [
      ["lines", "statements", "functions", "branches"].map((name) =>
        metric(totals?.[name]),
      ),
    ],
  );
}

function location({ start }) {
  return (
    "L" + start.line + (start.column === null ? "" : ":" + (start.column + 1))
  );
}

function caseLink(current, suite, index) {
  const entry = suite.cases[index];
  const label =
    entry.title + (entry.expectedFailure ? " [expected failure]" : "");
  return link(current, entry.detail, label);
}

function evidenceList(records, lookup, current, forBranch = false) {
  return list(
    records.map(
      ({ suite, index, hits, direct }) =>
        caseLink(current, lookup.get(suite), index) +
        "<br><small>" +
        escape(suite) +
        (forBranch
          ? " · " +
            hits +
            " case hit" +
            (hits === 1 ? "" : "s") +
            (direct
              ? " · Direct test of this module"
              : " · Observed in this module")
          : "") +
        "</small>",
    ),
  );
}

function moduleContent(module, lookup) {
  const current = modulePage(module);
  const files = Object.entries(module.directSuites);
  const allBranches = module.decisions.length
    ? module.decisions
        .map(
          (decision) =>
            '<article class="branch" id="branch-' +
            decision.id +
            '"><h3>' +
            escape(decision.kind) +
            " · " +
            link(
              current,
              module.detail + "#L" + decision.loc.start.line,
              location(decision.loc),
            ) +
            "</h3>" +
            (decision.expression
              ? "<p>" + code(decision.expression) + "</p>"
              : "") +
            list(
              decision.arms.map((arm, index) => {
                const status = arm.cases.length
                  ? "Observed in " +
                    arm.cases.length +
                    " case" +
                    (arm.cases.length === 1 ? "" : "s")
                  : arm.hits
                    ? "Aggregate only"
                    : "Uncovered";
                return (
                  "<strong>Path " +
                  (index + 1) +
                  " · " +
                  escape(arm.meaning) +
                  "</strong> " +
                  (arm.excerpt ? code(arm.excerpt) : "") +
                  '<br><span class="branch-status">' +
                  status +
                  "</span> · " +
                  arm.hits +
                  " full-run hit" +
                  (arm.hits === 1 ? "" : "s") +
                  (arm.cases.length
                    ? "<details><summary>Show cases and hit counts</summary>" +
                      evidenceList(arm.cases, lookup, current, true) +
                      "</details>"
                    : "")
                );
              }),
            ) +
            "</article>",
        )
        .join("")
    : "<p>Istanbul reported no instrumented branch arms for this file.</p>";
  const branchLinks = (ids) =>
    ids
      .map((id) => {
        const decision = module.decisions.find((branch) => branch.id === id);
        return link(current, current + "#branch-" + id, location(decision.loc));
      })
      .join(" · ");
  const units = module.functions.length
    ? table(
        [
          "Function or method",
          "Executable lines in range",
          "Branch arms in range",
          "Case evidence",
        ],
        module.functions.map((unit) => {
          const coverage = unit.coverage;
          return [
            link(current, module.detail + "#L" + unit.start, unit.name),
            fraction(coverage?.covered, coverage?.total),
            fraction(coverage?.branchCovered, coverage?.branches) +
              (unit.decisions.length
                ? "<br><small>" + branchLinks(unit.decisions) + "</small>"
                : ""),
            unit.cases.length
              ? "<details><summary>" +
                unit.cases.length +
                " reached this range</summary>" +
                evidenceList(unit.cases, lookup, current) +
                "</details>"
              : "No recorded case hits",
          ];
        }),
      )
    : "<p>Coverage for this file is reported at module level.</p>";
  const testMethods = files
    .map(([suiteFile, refs]) => {
      const suite = lookup.get(suiteFile);
      return (
        "<details><summary>" +
        escape(suiteFile) +
        " · " +
        refs.length +
        " cases</summary>" +
        "<p><strong>Tools</strong> " +
        escape(suite.tools.join(" · ")) +
        " · " +
        link(current, suite.detail, "Suite code and fixtures") +
        "</p>" +
        (suite.purpose ? "<p>" + escape(suite.purpose) + "</p>" : "") +
        table(
          [
            "Test case",
            "Scenario and assertion",
            "Lines reached in this module",
          ],
          refs.map(({ index, lines }) => {
            const test = suite.cases[index];
            return [
              caseLink(current, suite, index),
              escape(test.intent),
              fraction(lines.length, module.totals?.lines.total),
            ];
          }),
        ) +
        "</details>"
      );
    })
    .join("");
  return (
    "<h1>" +
    escape(module.file) +
    "</h1>" +
    "<h2>What the module does</h2><p>" +
    escape(module.purpose) +
    "</p>" +
    "<p class=actions>" +
    [
      link(current, module.detail, "Open source"),
      link(current, current + "#functions", "Functions"),
      link(current, current + "#tests", "Tests"),
      link(current, current + "#branches", "Branches"),
    ].join(" · ") +
    "</p>" +
    metrics(module.totals) +
    (!module.totals || !module.totals.lines.total
      ? "<p>This file has no executable line denominator in the coverage snapshot.</p>"
      : "") +
    '<h2 id="functions">Coverage by function or method</h2>' +
    units +
    (module.otherDecisions.length
      ? "<p>Decisions outside named functions " +
        branchLinks(module.otherDecisions) +
        "</p>"
      : "") +
    '<h2 id="tests">Unit tests and cases</h2>' +
    (files.length
      ? "<p>" +
        module.directCount +
        " direct cases across " +
        files.length +
        " suites.</p>" +
        testMethods
      : "<p>No direct unit tests are recorded for this module.</p>") +
    (module.observedOnly.length
      ? "<details><summary>" +
        module.observedOnly.length +
        " other cases executed code in this module</summary>" +
        evidenceList(module.observedOnly, lookup, current) +
        "</details>"
      : "") +
    '<h2 id="branches">Branch evidence</h2>' +
    allBranches
  );
}

function exampleContent(guide, suites, modules) {
  return guide.examples
    .map(
      (example) =>
        '<section id="' +
        example.id +
        '"><h3>' +
        escape(example.title) +
        "</h3><p>" +
        escape(example.description) +
        "</p>" +
        table(
          [
            "Path exercised",
            "How the case drives and checks it",
            "Cases and measured decisions",
          ],
          example.scenarios.map((scenario) => {
            const suite = suites.get(scenario.suite);
            const sourceModule = modules.get(scenario.source);
            const decisions = sourceModule.decisions.filter(({ id }) =>
              scenario.decisions.includes(id),
            );
            return [
              escape(scenario.path),
              escape(scenario.how) +
                "<br><small>" +
                escape(suite.tools.join(" · ")) +
                "</small>",
              list(
                scenario.cases.map((index) => caseLink(root, suite, index)),
              ) +
                "<small>" +
                link(
                  root,
                  modulePage(sourceModule) + "#branches",
                  sourceModule.file,
                ) +
                "</small>" +
                (decisions.length
                  ? "<details><summary>" +
                    decisions.length +
                    " decisions observed</summary>" +
                    list(
                      decisions.map((branch) =>
                        link(
                          root,
                          modulePage(sourceModule) + "#branch-" + branch.id,
                          location(branch.loc) +
                            " · " +
                            branch.kind +
                            (branch.expression
                              ? " · " + branch.expression
                              : ""),
                        ),
                      ),
                    ) +
                    "</details>"
                  : "<p><small>No branch counter changed in these cases.</small></p>"),
            ];
          }),
        ) +
        "</section>",
    )
    .join("");
}

function buildPages(guide) {
  const suites = new Map(guide.suites.map((suite) => [suite.file, suite]));
  const modules = new Map(guide.modules.map((module) => [module.file, module]));
  const { metrics: meta } = guide;
  page(
    root,
    "Behavior and test coverage",
    "<h1>Rentino behavior and test coverage</h1>" +
      "<p>" +
      meta.sourceCount +
      " source files · " +
      meta.suiteCount +
      " suites · " +
      meta.caseCount +
      " cases</p>" +
      metrics(meta.totals) +
      '<p class="actions">' +
      [
        link(root, "pdf/rentino-behavior-guide.pdf", "Companion PDF"),
        link(root, suitesPage, "All test suites and cases"),
        link(root, root + "#modules", "Source module index"),
        link(root, "index.html", "Detailed reference"),
      ].join(" · ") +
      "</p>" +
      '<h2 id="methods">How tests run and coverage is measured</h2>' +
      list(
        guide.methods.map(
          ([title, description]) =>
            "<strong>" + escape(title) + "</strong> " + escape(description),
        ),
      ) +
      "<p>" +
      guide.reached +
      " branch arms have a recorded case witness. " +
      guide.aggregateOnly +
      " have aggregate-only hits. " +
      (meta.totals.branches.total - meta.totals.branches.covered) +
      " were uncovered. A mapped decision can have one or several arms. Function rows count executable lines and branch arms in the source range, so nested ranges can overlap.</p>" +
      "<p>A direct test has an assertion mapped to the module. A case that executes an arm provides runtime evidence. Some of that execution happens while rendering or running a helper. Catch blocks can be covered by lines without a separate branch counter.</p>" +
      "<p>" +
      guide.expectedCases.length +
      " expected failure records the new-post publishing regression.</p>" +
      '<h2 id="examples">Worked examples</h2>' +
      list(
        guide.examples.map((item) =>
          link(root, root + "#" + item.id, item.title),
        ),
      ) +
      exampleContent(guide, suites, modules) +
      '<h2 id="modules">Source module index</h2>' +
      guide.sections
        .map(
          ({ id, title }) =>
            "<h3>" +
            escape(title) +
            "</h3>" +
            table(
              [
                "Module",
                "Line coverage",
                "Branch coverage",
                "Direct or observed cases",
              ],
              guide.modules
                .filter(({ section }) => id === section)
                .map((module) => [
                  link(root, modulePage(module), module.file),
                  metric(module.totals?.lines),
                  metric(module.totals?.branches),
                  module.directCount +
                    " direct · " +
                    module.observedCount +
                    " observed",
                ]),
            ),
        )
        .join(""),
  );
  page(
    suitesPage,
    "Unit test suites",
    "<h1>Unit test suites</h1><p>" +
      meta.caseCount +
      " cases across " +
      meta.suiteCount +
      " suites.</p>" +
      guide.suites
        .map(
          (suite) =>
            '<details id="' +
            suite.id +
            '"><summary>' +
            escape(suite.file) +
            " · " +
            suite.cases.length +
            " cases</summary>" +
            "<p>" +
            escape(suite.tools.join(" · ")) +
            " · " +
            link(suitesPage, suite.detail, "Suite code and setup") +
            "</p>" +
            (suite.purpose ? "<p>" + escape(suite.purpose) + "</p>" : "") +
            table(
              ["Case", "Scenario and assertion", "Direct targets"],
              suite.cases.map((entry, index) => [
                caseLink(suitesPage, suite, index),
                escape(entry.intent),
                entry.checked.length
                  ? list(
                      entry.checked.map((file) =>
                        link(suitesPage, modulePage(modules.get(file)), file),
                      ),
                    )
                  : "No direct association recorded",
              ]),
            ) +
            "</details>",
        )
        .join(""),
  );
  for (const entry of guide.modules)
    page(modulePage(entry), entry.file, moduleContent(entry, suites));
}

async function main() {
  const coverage = await readCoverage(inventory(), { traceBranches: true });
  const model = await makeReference(coverage);
  const manifest = JSON.parse(
    fs.readFileSync(path.join(output, "manifest.json"), "utf8"),
  );
  const guide = makeBehaviorGuide(model, coverage.branchEvidence, manifest);
  buildPages(guide);
  fs.writeFileSync(
    path.join(build, "behavior-guide.json"),
    JSON.stringify(guide),
    "utf8",
  );
  console.log(
    "Wrote the behavior guide for " +
      guide.modules.length +
      " source files and " +
      guide.metrics.caseCount +
      " test cases.",
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
