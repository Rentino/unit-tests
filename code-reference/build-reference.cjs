/* eslint-disable @typescript-eslint/no-require-imports -- This tool runs under Node CommonJS. */
const fs = require("node:fs");
const path = require("node:path");
const { reference, build } = require("./tools/inventory.cjs");
const { makeReference } = require("./tools/reference-model.cjs");

const output = path.join(reference, "output");
const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (symbol) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[symbol],
  );
const code = (value) => "<code>" + escape(value) + "</code>";
const encode = (file) => file.split("/").map(encodeURIComponent).join("/");
const ratio = (covered, total) =>
  total
    ? covered + "/" + total + " (" + ((covered / total) * 100).toFixed(1) + "%)"
    : "N/A";
const metrics = ["lines", "statements", "functions", "branches"];

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, "utf8");
}

function chapterPath(chapter) {
  return (
    (chapter.type === "source"
      ? "modules/"
      : chapter.type === "test"
        ? "tests/"
        : "support/") +
    chapter.file +
    "/index.html"
  );
}

function casePath(chapter, test) {
  return (
    path.posix.dirname(chapterPath(chapter)) + "/cases/" + test.id + ".html"
  );
}

function relativeLink(from, to) {
  return encode(path.posix.relative(path.posix.dirname(from), to));
}

function layout(title, body, current) {
  const stylesheet = relativeLink(current, "reference.css");
  const home = relativeLink(current, "index.html");
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    escape(title) +
    '</title><link rel="stylesheet" href="' +
    stylesheet +
    '"><body><header><a href="' +
    home +
    '">Rentino code and test reference</a></header><main>' +
    body +
    "</main></body></html>\n"
  );
}

function testLink(current, lookup, suite, index) {
  const test = lookup[suite].cases[index];
  return (
    '<a href="' +
    relativeLink(current, casePath(lookup[suite], test)) +
    '">' +
    escape(test.fullName) +
    "</a>"
  );
}

function coverageTable(totals) {
  const cells = metrics
    .map(
      (name) =>
        "<td>" +
        (totals
          ? escape(ratio(totals[name].covered, totals[name].total))
          : "N/A") +
        "</td>",
    )
    .join("");
  return (
    "<table><thead><tr><th>Lines</th><th>Statements</th><th>Functions</th><th>Branch arms</th></tr></thead><tbody><tr>" +
    cells +
    "</tr></tbody></table>"
  );
}

function lineTable(lines, hits) {
  return (
    '<table class="code-lines"><thead><tr><th>Line</th><th>Hits</th><th>Code</th><th>Explanation</th></tr></thead><tbody>' +
    lines
      .map(({ line, text, explanation }) => {
        const hit = hits?.[line];
        const state = hit > 0 ? "covered" : hit === 0 ? "uncovered" : "none";
        return (
          '<tr id="L' +
          line +
          '"><th scope="row"><a href="#L' +
          line +
          '">' +
          line +
          '</a></th><td class="' +
          state +
          '">' +
          (hit ?? "—") +
          '</td><td><pre dir="ltr">' +
          escape(text) +
          "</pre></td><td>" +
          escape(explanation) +
          "</td></tr>"
        );
      })
      .join("") +
    "</tbody></table>"
  );
}

function referenceRows(records, current, lookup, total) {
  if (!records.length) return "<p>No cases in this inventory.</p>";
  return (
    "<table><thead><tr><th>Case and suite</th><th>Executable lines reached</th></tr></thead><tbody>" +
    records
      .map(
        ({ suite, index, lines }) =>
          "<tr><td>" +
          testLink(current, lookup, suite, index) +
          "<br><small>" +
          escape(suite) +
          "</small></td><td>" +
          (total ? escape(ratio(lines.length, total)) : "N/A") +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table>"
  );
}

function sourceContent(chapter, lookup, current) {
  const total = chapter.totals?.lines.total ?? 0;
  const units = chapter.functions
    .map((unit) => {
      const measured = unit.coverage;
      const samples = unit.observed.map(({ suite, index }) =>
        testLink(current, lookup, suite, index),
      );
      return (
        "<tr><td>" +
        code(unit.name) +
        (unit.parameters.length
          ? "<small> (" + escape(unit.parameters.join(", ")) + ")</small>"
          : "") +
        '</td><td><a href="#L' +
        unit.start +
        '">' +
        unit.start +
        "–" +
        unit.end +
        "</a></td><td>" +
        (measured ? ratio(measured.covered, measured.total) : "N/A") +
        "</td><td>" +
        (measured ? ratio(measured.branchCovered, measured.branches) : "N/A") +
        "</td><td>" +
        (samples.length
          ? "<details><summary>" +
            samples.length +
            " observed cases</summary><ul>" +
            samples.map((sample) => "<li>" + sample + "</li>").join("") +
            "</ul></details>"
          : "None") +
        "</td></tr>"
      );
    })
    .join("");
  const unhit = chapter.untaken
    .map(
      ({ type, line, arms }) =>
        '<li><a href="#L' +
        line +
        '">Line ' +
        line +
        "</a> (" +
        escape(type) +
        ") · " +
        arms
          .map(
            (arm, i) =>
              "arm " +
              (i + 1) +
              ", line " +
              arm.start +
              ", " +
              arm.hits +
              " hits",
          )
          .join(" · ") +
        "</li>",
    )
    .join("");
  const directIds = new Set(
    chapter.direct.map((item) => item.suite + ":" + item.index),
  );
  const indirect = chapter.executedBy.filter(
    (item) => !directIds.has(item.suite + ":" + item.index),
  );
  return (
    "<h2>Measured coverage</h2>" +
    coverageTable(chapter.totals) +
    "<p>" +
    (chapter.totals
      ? "Line counts identify executable lines in the source map. A mark of 0 means no statement hit was recorded for the line. A dash means the instrumenter supplied no statement count for that line."
      : "This file has no runtime Istanbul map. Any structural assertion appears among the direct tests.") +
    "</p>" +
    (units
      ? "<h2>Functions and methods</h2><table><thead><tr><th>Declaration</th><th>Source lines</th><th>Lines</th><th>Branch arms</th><th>Cases with hits in the range</th></tr></thead><tbody>" +
        units +
        "</tbody></table>"
      : "") +
    (unhit
      ? "<details><summary>Branch arms with zero hits</summary><ul>" +
        unhit +
        "</ul></details>"
      : "") +
    '<h2>Direct tests</h2><p><a href="test-plan.json">Open the module’s test plan</a>. The source runner selects these cases first and uses measured indirect cases if there are no direct tests.</p>' +
    referenceRows(chapter.direct, current, lookup, total) +
    "<h2>Additional cases observed in this file</h2><details><summary>" +
    indirect.length +
    " cases</summary>" +
    referenceRows(indirect, current, lookup, total) +
    "</details><h2>Line-by-line source</h2>" +
    lineTable(chapter.lines, chapter.lineHits)
  );
}

function testSection(test, lookup, current) {
  const checked = test.checked
    .map(
      (file) =>
        '<a href="' +
        relativeLink(current, chapterPath(lookup[file])) +
        '">' +
        escape(file) +
        "</a>",
    )
    .join(", ");
  const observed = test.touched
    .map(({ file, lines, total, metrics }) => {
      const href = relativeLink(current, chapterPath(lookup[file]));
      return (
        '<tr><td><a href="' +
        href +
        '">' +
        escape(file) +
        "</a></td><td>" +
        escape(ratio(lines.length, total)) +
        "</td>" +
        ["statements", "functions", "branches"]
          .map((name) => {
            const metric = metrics[name];
            return (
              "<td>" + escape(ratio(metric.covered, metric.total)) + "</td>"
            );
          })
          .join("") +
        "<td>" +
        lines
          .map(
            (line) => '<a href="' + href + "#L" + line + '">' + line + "</a>",
          )
          .join(", ") +
        "</td></tr>"
      );
    })
    .join("");
  return (
    '<section class="case" id="' +
    test.id +
    '"><h2>' +
    escape(test.fullName) +
    "</h2><p>" +
    escape(test.intent) +
    "</p><p>" +
    (test.expectedFailure ? "<strong>Expected failure.</strong> " : "") +
    '<a href="#L' +
    test.declaration +
    '">Test code ' +
    test.declaration +
    "–" +
    test.end +
    "</a> · " +
    test.touchedLines +
    " distinct source lines reached while this case ran.</p><p>Direct checks on " +
    (checked || "the suite’s application path") +
    ".</p>" +
    (observed
      ? "<details><summary>Per-module coverage reached</summary><table><thead><tr><th>Module</th><th>Lines</th><th>Statements</th><th>Functions</th><th>Branch arms</th><th>Line numbers</th></tr></thead><tbody>" +
        observed +
        "</tbody></table></details>"
      : "<p>No case-time instrumented line hits were recorded. This can occur when a case inspects already loaded declarations or performs structural validation.</p>") +
    "</section>"
  );
}

function testContent(chapter, current) {
  const links = chapter.cases
    .map(
      (test) =>
        '<li><a href="' +
        relativeLink(current, casePath(chapter, test)) +
        '">' +
        escape(test.fullName) +
        "</a> · source line " +
        test.declaration +
        "</li>",
    )
    .join("");
  return (
    "<h2>Individual test cases</h2><ol>" +
    links +
    "</ol><h2>Line-by-line test code</h2>" +
    lineTable(chapter.lines)
  );
}

function indexPage(model) {
  const { metadata, volumes, chapters } = model;
  const cards = volumes
    .map(([key, title]) => {
      const files = chapters.filter((c) => c.volume === key);
      return (
        '<section><h2 id="' +
        key +
        '">' +
        escape(title) +
        '</h2><p><a href="pdf/' +
        key +
        '.pdf">PDF volume</a></p>' +
        "<table><thead><tr><th>File</th><th>Physical lines</th><th>Line coverage or case count</th></tr></thead><tbody>" +
        files
          .map(
            (chapter) =>
              '<tr><td><a href="' +
              encode(chapterPath(chapter)) +
              '">' +
              escape(chapter.file) +
              "</a></td><td>" +
              chapter.lines.length +
              "</td><td>" +
              (chapter.cases
                ? chapter.cases.length + " cases"
                : chapter.totals
                  ? ratio(
                      chapter.totals.lines.covered,
                      chapter.totals.lines.total,
                    )
                  : "N/A") +
              "</td></tr>",
          )
          .join("") +
        "</tbody></table></section>"
      );
    })
    .join("");
  const body =
    '<p class="kicker">Engineering handbook</p><h1>Rentino code and test reference</h1>' +
    "<p>Source chapters include every physical line, a functional overview, the recorded test evidence, and links to relevant assertions. Code structure notes are produced from the parsed source. Feature overviews, direct-test links, and selected workflow explanations are curated.</p>" +
    '<p class="actions"><a href="pdf/rentino-handbook.pdf">Start with the PDF handbook</a> · <a href="coverage/files.csv">Coverage by file</a></p>' +
    "<p>" +
    metadata.sourceCount +
    " source files · " +
    metadata.sourceLines +
    " source lines · " +
    metadata.suiteCount +
    " suites · " +
    metadata.caseCount +
    " executed cases</p>" +
    coverageTable(metadata.totals) +
    "<p>Coverage measures execution, including setup and module initialization in aggregate totals. Per-case data covers the test and its hooks. The direct-test lists identify the behavior each assertion verifies.</p>" +
    "<nav><h2>Volumes and module chapters</h2><ul>" +
    volumes
      .map(
        ([key, label]) =>
          '<li><a href="#' + key + '">' + escape(label) + "</a></li>",
      )
      .join("") +
    "</ul></nav>" +
    cards;
  return layout("Rentino code and test reference", body, "index.html");
}

async function main() {
  const model = await makeReference();
  const { chapters, metadata, volumes } = model;
  const lookup = Object.fromEntries(
    chapters.map((chapter) => [chapter.file, chapter]),
  );
  for (const chapter of chapters) {
    const current = chapterPath(chapter);
    const body =
      '<p class="kicker">' +
      escape(
        {
          source: "Source module",
          test: "Test suite",
          support: "Test infrastructure",
        }[chapter.type],
      ) +
      "</p><h1>" +
      code(chapter.file) +
      "</h1><p>" +
      escape(chapter.purpose) +
      "</p>" +
      (chapter.type === "source"
        ? sourceContent(chapter, lookup, current)
        : chapter.type === "test"
          ? testContent(chapter, current)
          : "<h2>Line-by-line support code</h2>" + lineTable(chapter.lines));
    write(path.join(output, current), layout(chapter.file, body, current));
    if (chapter.type === "test") {
      for (const test of chapter.cases) {
        const target = casePath(chapter, test);
        const content =
          '<p class="kicker">Unit test case</p><h1>' +
          escape(test.name) +
          '</h1><p><a href="' +
          relativeLink(target, current) +
          '">Full suite and shared setup</a> · ' +
          code(chapter.file) +
          "</p>" +
          testSection(test, lookup, target) +
          "<h2>Line-by-line test code</h2>" +
          lineTable(chapter.lines.slice(test.declaration - 1, test.end));
        write(
          path.join(output, target),
          layout(test.fullName, content, target),
        );
      }
    }
    if (chapter.type === "source") {
      const toCase = ({ suite, index, lines }) => {
        const test = lookup[suite].cases[index];
        return {
          suite,
          test: test.fullName,
          testLine: test.declaration,
          observedLines: lines,
          expectedFailure: test.expectedFailure,
        };
      };
      write(
        path.join(output, path.posix.dirname(current), "test-plan.json"),
        JSON.stringify(
          {
            file: chapter.file,
            sourceHash: metadata.inputs[chapter.file],
            direct: chapter.direct.map(toCase),
            observed: chapter.executedBy.map(toCase),
          },
          null,
          2,
        ) + "\n",
      );
    }
  }
  write(path.join(output, "index.html"), indexPage(model));
  write(
    path.join(output, "reference.css"),
    fs.readFileSync(path.join(reference, "tools/reference.css"), "utf8"),
  );
  const source = chapters.filter((chapter) => chapter.type === "source");
  const csvHeader =
    "file,physical_lines," +
    metrics
      .flatMap((key) => [key + "_covered", key + "_total", key + "_pct"])
      .join(",") +
    ",direct_cases,observed_cases";
  const csvRows = source.map((chapter) =>
    [
      JSON.stringify(chapter.file),
      chapter.lines.length,
      ...metrics.flatMap((key) => {
        const info = chapter.totals?.[key];
        return info?.total
          ? [info.covered, info.total, info.pct]
          : ["", "", ""];
      }),
      chapter.direct.length,
      chapter.executedBy.length,
    ].join(","),
  );
  write(
    path.join(output, "coverage/files.csv"),
    [csvHeader, ...csvRows].join("\n") + "\n",
  );
  write(
    path.join(output, "coverage/summary.json"),
    JSON.stringify(
      {
        sourceFiles: metadata.sourceCount,
        measuredFiles: metadata.measuredSourceFiles,
        totals: metadata.totals,
        suites: metadata.suiteCount,
        cases: metadata.caseCount,
        expectedFailures: chapters
          .flatMap((chapter) => chapter.cases ?? [])
          .filter((test) => test.expectedFailure).length,
        files: Object.fromEntries(
          source.map(({ file, totals }) => [file, totals]),
        ),
      },
      null,
      2,
    ) + "\n",
  );
  write(
    path.join(output, "manifest.json"),
    JSON.stringify(
      {
        metadata,
        chapters: chapters.map((chapter) => ({
          file: chapter.file,
          type: chapter.type,
          lines: chapter.lines.length,
          chapter: chapterPath(chapter),
          ...(chapter.cases
            ? { cases: chapter.cases.map((test) => casePath(chapter, test)) }
            : {}),
        })),
        pdfs: [
          "pdf/rentino-handbook.pdf",
          ...volumes.map(([key]) => "pdf/" + key + ".pdf"),
        ],
        model: path
          .relative(reference, path.join(build, "reference-model.json"))
          .replaceAll("\\", "/"),
      },
      null,
      2,
    ) + "\n",
  );
  process.stdout.write(
    "Wrote " +
      chapters.length +
      " chapters for " +
      metadata.sourceCount +
      " source modules and " +
      metadata.caseCount +
      " test cases.\n",
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
