/* eslint-disable @typescript-eslint/no-require-imports -- This command runs under Node CommonJS. */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const {
  reference,
  repository,
  fingerprints,
} = require("./tools/inventory.cjs");

const [argument, ...flags] = process.argv.slice(2);
if (flags.some((flag) => flag !== "--observed") || !argument) {
  console.error(
    "Usage: node run-module.cjs <repo-relative-source-path> [--observed]",
  );
  process.exit(2);
}
const filename = argument.replaceAll("\\", "/").replace(/^\.\//, "");
const output = path.join(reference, "output");
const manifest = JSON.parse(
  fs.readFileSync(path.join(output, "manifest.json"), "utf8"),
);
const chapter = manifest.chapters.find(
  (entry) => entry.file === filename && entry.type === "source",
);
if (!chapter) {
  console.error("No source chapter for " + filename);
  process.exit(2);
}
const plan = JSON.parse(
  fs.readFileSync(
    path.join(output, path.dirname(chapter.chapter), "test-plan.json"),
    "utf8",
  ),
);
const candidates =
  flags.includes("--observed") || plan.direct.length === 0
    ? plan.observed
    : plan.direct;
if (candidates.length === 0) {
  console.log("No direct or measured test cases for " + filename);
  process.exit(0);
}
const suites = [...new Set(candidates.map(({ suite }) => suite))];
const hashes = fingerprints([chapter.file, ...suites]);
if (
  Object.entries(hashes).some(
    ([file, hash]) => manifest.metadata.inputs[file] !== hash,
  )
) {
  console.error(
    "The test plan is stale. Rerun coverage and rebuild the reference.",
  );
  process.exit(2);
}
const names = [...new Set(candidates.map(({ test }) => test))];
const escaped = names.map((name) =>
  name.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"),
);
const pattern = "^(?:" + escaped.join("|") + ")$";
const result = spawnSync(
  process.execPath,
  [
    path.join(reference, "run-tests.cjs"),
    "--runTestsByPath",
    ...suites,
    "--testNamePattern",
    pattern,
  ],
  { cwd: repository, stdio: "inherit" },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
