/* eslint-disable @typescript-eslint/no-require-imports -- Jest loads environments as CommonJS. */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

function counters(coverage) {
  return {
    s: { ...coverage.s },
    f: { ...coverage.f },
    b: Object.fromEntries(
      Object.entries(coverage.b).map(([key, arms]) => [key, [...arms]]),
    ),
  };
}

function positiveDelta(before, after, shapes) {
  const files = {};
  for (const [file, current] of Object.entries(after)) {
    const previous = before[file];
    const s = Object.fromEntries(
      Object.entries(current.s)
        .filter(([key, hits]) => hits > (previous?.s[key] ?? 0))
        .map(([key, hits]) => [key, hits - (previous?.s[key] ?? 0)]),
    );
    const f = Object.fromEntries(
      Object.entries(current.f)
        .filter(([key, hits]) => hits > (previous?.f[key] ?? 0))
        .map(([key, hits]) => [key, hits - (previous?.f[key] ?? 0)]),
    );
    const b = Object.fromEntries(
      Object.entries(current.b)
        .map(([key, arms]) => [
          key,
          arms.map((hits, index) =>
            Math.max(0, hits - (previous?.b[key]?.[index] ?? 0)),
          ),
        ])
        .filter(([, arms]) => arms.some(Boolean)),
    );
    if (
      Object.keys(s).length ||
      Object.keys(f).length ||
      Object.keys(b).length
    ) {
      const { statementMap, fnMap, branchMap, inputSourceMap } = current;
      shapes[file] = {
        path: file,
        statementMap,
        fnMap,
        branchMap,
        inputSourceMap,
      };
      files[file] = { s, f, b };
    }
  }
  return files;
}

function testLocation(test, suitePath) {
  const stack = test.asyncError?.stack ?? "";
  const normalized = stack.replaceAll("\\", "/");
  const normalizedPath = suitePath.replaceAll("\\", "/");
  for (const line of normalized.split("\n")) {
    const offset = line
      .toLowerCase()
      .indexOf(normalizedPath.toLowerCase() + ":");
    if (offset < 0) continue;
    const position = /^:(\d+):(\d+)/.exec(
      line.slice(offset + normalizedPath.length),
    );
    if (position) return Number(position[1]);
  }
  return null;
}

function fullName(test) {
  const names = [test.name];
  for (let parent = test.parent; parent?.parent; parent = parent.parent) {
    names.unshift(parent.name);
  }
  return names.join(" ");
}

function withCoverage(BaseEnvironment) {
  return class CoverageEnvironment extends BaseEnvironment {
    constructor(config, context) {
      super(config, context);
      this.suitePath = context.testPath;
      this.cases = [];
      this.shapes = {};
    }

    async handleTestEvent(event, state) {
      await super.handleTestEvent?.(event, state);
      if (!process.env.RENTINO_CASE_COVERAGE_DIR) return;
      if (event.name === "test_start") {
        this.before = Object.fromEntries(
          Object.entries(this.global.__coverage__ ?? {}).map(
            ([file, coverage]) => [file, counters(coverage)],
          ),
        );
      }
      if (event.name === "test_done") {
        this.cases.push({
          name: event.test.name,
          fullName: fullName(event.test),
          line: testLocation(event.test, this.suitePath),
          status: event.test.errors.length ? "failed" : "passed",
          expectedFailure: event.test.failing === true,
          files: positiveDelta(
            this.before ?? {},
            this.global.__coverage__ ?? {},
            this.shapes,
          ),
        });
        this.before = undefined;
      }
    }

    async teardown() {
      const directory = process.env.RENTINO_CASE_COVERAGE_DIR;
      try {
        if (directory && this.cases.length) {
          const key = crypto
            .createHash("sha256")
            .update(this.suitePath)
            .digest("hex")
            .slice(0, 20);
          fs.writeFileSync(
            path.join(directory, key + ".json"),
            JSON.stringify({
              suitePath: this.suitePath,
              shapes: this.shapes,
              cases: this.cases,
            }),
          );
        }
      } finally {
        await super.teardown();
      }
    }
  };
}

module.exports = { withCoverage };
