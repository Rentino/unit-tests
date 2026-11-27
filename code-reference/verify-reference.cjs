/* eslint-disable @typescript-eslint/no-require-imports -- This command runs under Node CommonJS. */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const {
  reference,
  repository,
  fingerprints,
  inventory,
} = require("./tools/inventory.cjs");

const output = path.join(reference, "output");
const manifest = JSON.parse(
  fs.readFileSync(path.join(output, "manifest.json"), "utf8"),
);
const { source, tests, support } = inventory();
assert.deepEqual(
  fingerprints([...source, ...tests, ...support]),
  manifest.metadata.inputs,
  "Source snapshot changed",
);
assert.deepEqual(
  manifest.chapters
    .filter(({ type }) => type === "source")
    .map(({ file }) => file)
    .sort(),
  source,
);
assert.deepEqual(
  manifest.chapters
    .filter(({ type }) => type === "test")
    .map(({ file }) => file)
    .sort(),
  tests,
);
const recordedPages = new Map();
const html = new Map();
const encode = (value) =>
  value.replace(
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
const read = (name) => fs.readFileSync(path.join(output, name), "utf8");
const plan = (name) => JSON.parse(read(name));

html.set("index.html", read("index.html"));
for (const entry of manifest.chapters) {
  const document = read(entry.chapter);
  html.set(entry.chapter, document);
  const lines = fs
    .readFileSync(path.join(repository, entry.file), "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/\n$/, "")
    .split("\n");
  assert.equal(lines.length, entry.lines, entry.file);
  const rendered = [
    ...document.matchAll(
      /<tr id="L(\d+)"><th[^>]*>.*?<\/th><td[^>]*>.*?<\/td><td><pre dir="ltr">(.*?)<\/pre><\/td><td>(.*?)<\/td><\/tr>/g,
    ),
  ];
  assert.equal(
    rendered.length,
    lines.length,
    "Missing physical lines in " + entry.file,
  );
  rendered.forEach(([, number, code, explanation], index) => {
    assert.equal(Number(number), index + 1, entry.file);
    assert.equal(
      code,
      encode(lines[index]),
      "Code changed at " + entry.file + ":" + number,
    );
    if (lines[index].trim())
      assert(
        explanation.trim(),
        "No explanation at " + entry.file + ":" + number,
      );
  });
  if (entry.type === "source") {
    const sourcePlan = plan(
      path.posix.join(path.posix.dirname(entry.chapter), "test-plan.json"),
    );
    assert.equal(sourcePlan.sourceHash, manifest.metadata.inputs[entry.file]);
    assert.equal(sourcePlan.file, entry.file);
    for (const item of [...sourcePlan.direct, ...sourcePlan.observed]) {
      assert(
        tests.includes(item.suite),
        "Unrecognized test suite " + item.suite,
      );
      assert(
        item.observedLines.every((line) => line >= 1 && line <= lines.length),
      );
    }
  }
  for (const file of entry.cases ?? []) {
    assert(!html.has(file), "Duplicate case chapter " + file);
    const doc = read(file);
    html.set(file, doc);
    assert(doc.includes("Line-by-line test code"));
  }
}
const caseCount = manifest.chapters.reduce(
  (count, entry) => count + (entry.cases?.length ?? 0),
  0,
);
assert.equal(caseCount, manifest.metadata.caseCount);
for (const [file, doc] of html) {
  recordedPages.set(
    file,
    new Set([...doc.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1])),
  );
}
const exists = new Map();
for (const [file, doc] of html) {
  for (const link of new Set(
    [...doc.matchAll(/href="([^"]+)"/g)].map((match) => match[1]),
  )) {
    const [target, anchor] = link.split("#");
    const filename = target
      ? path.posix.normalize(
          path.posix.join(path.posix.dirname(file), decodeURIComponent(target)),
        )
      : file;
    if (!exists.has(filename))
      exists.set(filename, fs.existsSync(path.join(output, filename)));
    assert(
      exists.get(filename),
      "Broken link from " + file + " to " + filename,
    );
    if (anchor)
      assert(
        recordedPages.get(filename)?.has(anchor),
        "Broken anchor " + filename + "#" + anchor,
      );
  }
}
for (const file of manifest.pdfs) {
  const buffer = fs.readFileSync(path.join(output, file));
  assert(
    buffer.subarray(0, 5).toString("ascii") === "%PDF-",
    "Invalid PDF " + file,
  );
}
console.log(
  "Verified " +
    source.length +
    " source modules, " +
    caseCount +
    " separate cases, " +
    manifest.pdfs.length +
    " PDFs, source line parity, and all HTML links.",
);
