/* eslint-disable @typescript-eslint/no-require-imports -- This tool runs under Node CommonJS. */
const fs = require("node:fs");
const path = require("node:path");
const {
  createCoverageMap,
} = require("../../../backend/node_modules/istanbul-lib-coverage");
const {
  createSourceMapStore,
} = require("../../../backend/node_modules/istanbul-lib-source-maps");
const { build, relative, fingerprints } = require("./inventory.cjs");

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

function assertFresh(checkpoint, inputs) {
  if (!checkpoint.inputs)
    throw new Error(
      "Run run-tests.cjs --coverage to create a source fingerprint.",
    );
  const actual = fingerprints(inputs);
  const paths = new Set([
    ...Object.keys(actual),
    ...Object.keys(checkpoint.inputs),
  ]);
  const altered = [...paths].filter(
    (file) => actual[file] !== checkpoint.inputs[file],
  );
  if (altered.length)
    throw new Error(
      "Coverage needs to be refreshed for changed files:\n" +
        altered.join("\n"),
    );
}

function emptyDelta(shape, delta) {
  return {
    ...shape,
    s: Object.fromEntries(
      Object.keys(shape.statementMap).map((key) => [key, delta.s[key] ?? 0]),
    ),
    f: Object.fromEntries(
      Object.keys(shape.fnMap).map((key) => [key, delta.f[key] ?? 0]),
    ),
    b: Object.fromEntries(
      Object.entries(shape.branchMap).map(([key, entry]) => [
        key,
        delta.b[key] ?? entry.locations.map(() => 0),
      ]),
    ),
  };
}

const branchShape = ({ type, loc, locations }) =>
  JSON.stringify([type, loc, locations]);

function indexBranches(aggregate) {
  return Object.fromEntries(
    aggregate.files().map((file) => {
      const coverage = aggregate.fileCoverageFor(file);
      const byShape = new Map();
      const decisions = Object.entries(coverage.branchMap).map(
        ([id, branch]) => {
          const decision = {
            id,
            type: branch.type,
            loc: branch.loc,
            arms: branch.locations.map((loc, index) => ({
              loc,
              hits: coverage.b[id][index],
              cases: [],
            })),
          };
          const shape = branchShape(branch);
          if (byShape.has(shape))
            throw new Error("Indistinguishable branch mappings in " + file);
          byShape.set(shape, decision);
          return decision;
        },
      );
      return [relative(file), { decisions, byShape }];
    }),
  );
}

function traceCaseBranches(index, coverage, suite, caseIndex, file) {
  for (const [id, hits] of Object.entries(coverage.b)) {
    if (!hits.some(Boolean)) continue;
    const mapped = index.byShape.get(branchShape(coverage.branchMap[id]));
    if (!mapped)
      throw new Error(
        "Cannot match case branches for " + suite + " in " + file,
      );
    for (const [arm, count] of hits.entries()) {
      if (!count) continue;
      const target = mapped.arms[arm];
      if (!target?.hits || count > target.hits)
        throw new Error("Case branch hits disagree with totals in " + file);
      target.cases.push({ suite, index: caseIndex, hits: count });
    }
  }
}

async function readCoverage(scope, { traceBranches = false } = {}) {
  const checkpoint = readJson(path.join(build, "latest-coverage.json"));
  assertFresh(checkpoint, [...scope.source, ...scope.tests, ...scope.support]);
  const folder = path.join(build, checkpoint.cases);
  const result = readJson(path.join(folder, "jest-result.json"));
  if (!result.success)
    throw new Error("The selected Jest checkpoint is unsuccessful.");

  const aggregate = createCoverageMap(
    readJson(path.join(build, checkpoint.coverage)),
  );
  const branchIndex = traceBranches ? indexBranches(aggregate) : null;
  const perFile = Object.fromEntries(
    aggregate.files().map((absolute) => {
      const entry = aggregate.fileCoverageFor(absolute);
      return [
        relative(absolute),
        {
          lines: entry.getLineCoverage(),
          totals: entry.toSummary().toJSON(),
          functions: Object.entries(entry.fnMap).map(([key, fn]) => ({
            start: fn.loc.start.line,
            end: fn.loc.end.line,
            name: fn.name,
            hits: entry.f[key],
          })),
          branches: Object.entries(entry.branchMap).map(([key, branch]) => ({
            type: branch.type,
            line: branch.loc.start.line,
            arms: branch.locations.map((location, index) => ({
              start: location.start.line,
              end: location.end.line,
              hits: entry.b[key][index],
            })),
          })),
        },
      ];
    }),
  );
  const sources = new Set(scope.source);
  const suiteSet = new Set(scope.tests);
  const perSuite = {};
  const executedBy = {};
  const store = createSourceMapStore();
  for (const item of fs
    .readdirSync(folder)
    .filter((file) => /^[a-f0-9]{20}\.json$/.test(file))) {
    const raw = readJson(path.join(folder, item));
    const suitePath = relative(raw.suitePath);
    if (!suiteSet.has(suitePath))
      throw new Error("Unexpected Jest suite " + suitePath);
    const cases = [];
    for (const [index, test] of raw.cases.entries()) {
      const { files, ...details } = test;
      const rawMap = createCoverageMap(
        Object.fromEntries(
          Object.entries(files).map(([file, delta]) => [
            file,
            emptyDelta(raw.shapes[file], delta),
          ]),
        ),
      );
      const remapped = await store.transformCoverage(rawMap);
      const measured = {};
      const caseMetrics = {};
      for (const absolute of remapped.files()) {
        const filename = relative(absolute);
        if (!sources.has(filename)) continue;
        const caseFile = remapped.fileCoverageFor(absolute);
        if (branchIndex?.[filename])
          traceCaseBranches(
            branchIndex[filename],
            caseFile,
            suitePath,
            index,
            filename,
          );
        const lineHits = caseFile.getLineCoverage();
        const lines = Object.entries(lineHits)
          .filter(([, hits]) => hits > 0)
          .map(([line]) => Number(line));
        if (!lines.length) continue;
        const globalLines = perFile[filename]?.lines ?? {};
        if (lines.some((line) => !globalLines[line])) {
          throw new Error(
            "Per-case coverage disagrees with total coverage in " +
              filename +
              " for " +
              test.fullName,
          );
        }
        measured[filename] = lines;
        caseMetrics[filename] = caseFile.toSummary().toJSON();
        (executedBy[filename] ??= []).push({ suite: suitePath, index, lines });
      }
      cases.push({ ...details, measured, caseMetrics });
    }
    perSuite[suitePath] = cases;
  }
  const caseCount = Object.values(perSuite).reduce(
    (count, suite) => count + suite.length,
    0,
  );
  if (
    Object.keys(perSuite).length !== result.numTotalTestSuites ||
    caseCount !== result.numTotalTests ||
    scope.tests.length !== result.numTotalTestSuites
  ) {
    throw new Error("Coverage events do not match the full Jest run.");
  }
  return {
    caseCount,
    suiteCount: result.numTotalTestSuites,
    perFile,
    totals: aggregate.getCoverageSummary().toJSON(),
    perSuite,
    executedBy,
    ...(branchIndex && {
      branchEvidence: Object.fromEntries(
        Object.entries(branchIndex).map(([file, { decisions }]) => [
          file,
          decisions,
        ]),
      ),
    }),
    coverageFolder: checkpoint.cases,
  };
}

module.exports = { readCoverage };
