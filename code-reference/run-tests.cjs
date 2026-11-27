/* eslint-disable @typescript-eslint/no-require-imports -- This command runs under Node CommonJS. */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const {
  repository,
  build,
  inventory,
  fingerprints,
} = require("./tools/inventory.cjs");

const args = process.argv.slice(2);
const hasCoverage = args.includes("--coverage");
const environment = { ...process.env };
let hashes;
let reportFile;
const jestArgs = [
  path.join(repository, "backend/node_modules/jest/bin/jest.js"),
  "--config",
  path.join(__dirname, "jest.reference.cjs"),
  "--runInBand",
  "--no-cache",
  ...args,
];

if (hasCoverage) {
  fs.mkdirSync(build, { recursive: true });
  environment.RENTINO_CASE_COVERAGE_DIR = fs.mkdtempSync(
    path.join(build, "case-counters-"),
  );
  reportFile = path.join(
    environment.RENTINO_CASE_COVERAGE_DIR,
    "jest-result.json",
  );
  jestArgs.push(
    "--json",
    "--outputFile",
    reportFile,
    "--coverageDirectory",
    path.join(environment.RENTINO_CASE_COVERAGE_DIR, "istanbul"),
  );
  const { source, tests, support } = inventory();
  hashes = fingerprints([...source, ...tests, ...support]);
}

const result = spawnSync(process.execPath, jestArgs, {
  cwd: repository,
  env: environment,
  stdio: "inherit",
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;

if (reportFile && fs.existsSync(reportFile)) {
  const report = JSON.parse(fs.readFileSync(reportFile, "utf8"));
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + "\n");

  const { tests } = inventory();
  if (
    result.status === 0 &&
    report.numTotalTestSuites === tests.length &&
    !report.numPendingTests
  ) {
    const folder = path.basename(path.dirname(reportFile));
    fs.writeFileSync(
      path.join(build, "latest-coverage.json"),
      JSON.stringify(
        {
          cases: folder,
          coverage: path.join(folder, "istanbul/coverage-final.json"),
          inputs: hashes,
        },
        null,
        2,
      ) + "\n",
    );
  }
}
