/* eslint-disable @typescript-eslint/no-require-imports -- This tool runs under Node CommonJS. */
const fs = require("node:fs");
const path = require("node:path");
const {
  inventory,
  repository,
  build,
  fingerprints,
} = require("./inventory.cjs");
const { typescriptGuide } = require("./explain-ts.cjs");
const { staticGuide } = require("./explain-static.cjs");
const { readCoverage } = require("./coverage-model.cjs");
const {
  notes,
  workflows,
  checks,
  expandedSuites,
  expandedCaseChecks,
} = require("./subject-notes.cjs");
const standalonePrefix = "comment-unit-tests/";

const originalChecks = [
  [
    "backend/src/auth/dto/register.dto.spec.ts",
    "backend/src/auth/dto/register.dto.ts",
  ],
  [
    "backend/src/common/utils/dates.spec.ts",
    "backend/src/common/utils/dates.ts",
  ],
  [
    "backend/src/common/utils/duration.spec.ts",
    "backend/src/common/utils/duration.ts",
  ],
  [
    "backend/src/rentals/rental-status.spec.ts",
    "backend/src/rentals/rental-status.ts",
  ],
];

const originalTestPurpose = {
  "backend/src/auth/dto/register.dto.spec.ts": [
    "Builds two decorated registration DTOs from valid data, changing only the self-service role. Both CUSTOMER and PROVIDER have zero validation errors.",
    "Valid registration details paired with ADMIN must produce DTO validation errors.",
    "Replaces the role with SUPERUSER and requires validation to reject that unsupported value.",
    "Keeps the other fields valid and separately checks a short password, an all-lowercase password, and a password without digits.",
    "Changes the otherwise valid object to an invalid email and then to a one-character name. Each input must produce a validation error.",
  ],
  "backend/src/common/utils/dates.spec.ts": [
    "Parses a date-only string and compares its ISO timestamp with the UTC-midnight equivalent.",
    "Invalid text and an empty date each produce null.",
    "Parses two calendar boundaries and verifies the whole-day difference is three.",
    "With the exact same start and end, nightsBetween returns zero. The rental service has a separate test for rejecting that interval.",
    "Converts the parsed UTC-midnight Date back into the original date-only string.",
  ],
  "backend/src/common/utils/duration.spec.ts": [
    "Exercises minute, day, second, and hour suffixes by converting them to their equivalent seconds.",
    "A number with no suffix is interpreted as seconds.",
    "Empty text, an unsupported duration word, and a negative value each use the configured fallback.",
  ],
  "backend/src/rentals/rental-status.spec.ts": [
    "A provider can confirm or cancel a placed order.",
    "A customer can cancel a placed or confirmed order. Confirming a placed order as the customer is rejected.",
    "A provider can move PAID to PICKED_UP to RETURNED. The direct PAID to RETURNED transition is denied.",
    "SYSTEM can mark both placed and confirmed rentals PAID. The provider cannot advance a placed rental directly to PAID.",
    "Every actor has an empty transition list from RETURNED or CANCELLED.",
    "Both direct return and direct pickup are rejected for a placed order.",
    "Every reserving status is also blocking, and cancelled or returned rentals no longer block dates.",
  ],
};

const customTestPurpose = {
  "comment-unit-tests/backend/auth/jwt-guard.test.cjs:68":
    "Use the cookie or Bearer header in the case row and make the verifier reject. Check that the guard verifies the selected token once, returns the public 401 message, and leaves the request without a user.",
  "comment-unit-tests/backend/rentals-and-payments.test.cjs:34":
    "Compare the complete transition list for the customer, provider, and system for the starting status in the case name. Every parameterized row uses the same assertions.",
  "comment-unit-tests/backend/seed.test.cjs:65":
    "Run the real seed twice against the same Map-backed Prisma fake under a fixed UTC clock. Compare reported row counts to guard stable-key upserts. Check roles, image paths, exclusive dates, integer Rial subtotals, payment links, and availability and rating aggregates.",
};

const volumes = [
  ["frontend-shared", "Frontend shared modules"],
  ["frontend-public", "Public and authentication routes"],
  ["frontend-dashboards", "Dashboard routes"],
  ["backend", "Backend modules and persistence"],
  ["tests", "Unit test source and infrastructure"],
];

function classify(file, type) {
  if (type !== "source") return "tests";
  if (file.startsWith("backend/")) return "backend";
  if (file.startsWith("src/app/dashboard/")) return "frontend-dashboards";
  if (file.startsWith("src/app/") && !file.endsWith(".css"))
    return "frontend-public";
  return "frontend-shared";
}

function filePurpose(file, guide, type) {
  if (notes[file]) return notes[file];
  const suiteGuide = expandedSuites[file.replace(standalonePrefix, "")];
  if (type === "test" && suiteGuide) return suiteGuide.purpose;
  if (type === "test")
    return "This suite registers the cases listed below. Its setup, mocks, and assertions are annotated in the source walkthrough.";
  if (type === "support")
    return "Shared configuration or test infrastructure loaded by the unit runner. The walkthrough identifies the exported options and how the helpers are wired.";
  const names = guide.declarations.slice(0, 9).join(", ");
  if (file.endsWith(".controller.ts"))
    return (
      "Nest HTTP controller. Handler decorators declare routing and request checks, and the handlers forward validated arguments to services. Declarations: " +
      names +
      "."
    );
  if (file.endsWith(".module.ts"))
    return (
      "Nest feature wiring. The module metadata registers the associated controllers, providers, and exported dependencies. Declares " +
      names +
      "."
    );
  if (file.endsWith(".dto.ts"))
    return (
      "Defines a DTO used at an API boundary. Its decorators describe input constraints and any transformation to apply before a controller uses the value. Declares " +
      names +
      "."
    );
  if (file.endsWith(".tsx")) {
    const base = file.split("/").at(-1).replace(".tsx", "");
    if (base === "loading")
      return "Next.js segment loading UI. The returned element tree provides the route’s temporary loading state.";
    if (base === "not-found")
      return "Next.js not-found boundary UI for the surrounding route segment.";
    if (base === "layout")
      return "Layout for the surrounding route segment. It renders or wraps the supplied child elements. Read the calls and returned tree for the providers or navigation in this segment.";
    return (
      "React module for " +
      file.split("/").at(-2) +
      (base === "page" ? " route UI" : " / " + base.replaceAll("-", " ")) +
      ". " +
      (names
        ? "Declarations include " + names + "."
        : "The returned React tree defines the rendered content.")
    );
  }
  if (file.endsWith(".sql"))
    return "Database SQL executed by the setup or migration process. The annotated statements identify the schema, index, and constraint changes.";
  if (file.endsWith(".toml"))
    return "Prisma migration metadata recording the database provider for this migration history.";
  return (
    "Defines " +
    (names || "the module’s configuration and exports") +
    ". The annotated source shows the declarations and their effects."
  );
}

function previousDescriptions() {
  const guide = path.join(
    repository,
    "comment-unit-tests/TEST-DOCUMENTATION.md",
  );
  const descriptions = { ...customTestPurpose };
  if (!fs.existsSync(guide)) return descriptions;
  for (const line of fs.readFileSync(guide, "utf8").split(/\r?\n/)) {
    if (!line.startsWith("|")) continue;
    const link = /\[Source\]\(([^)]+#L(\d+))\)/.exec(line);
    if (!link) continue;
    const file = link[1].replace(/#L\d+$/, "");
    const explanation = line
      .split("|")
      .slice(2)
      .join("|")
      .replace(/\[Source\]\([^)]+\)/, "")
      .replace(/\|\s*$/, "")
      .replaceAll(String.fromCharCode(96), "")
      .trim();
    descriptions["comment-unit-tests/" + file + ":" + link[2]] = explanation;
  }
  return descriptions;
}

function sectionId(file) {
  return file.replaceAll(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase();
}

function makeChapter(file, type) {
  const text = fs.readFileSync(path.join(repository, file), "utf8");
  const explainer = /\.(tsx?|cjs|js|json|desabled)$/.test(file)
    ? typescriptGuide
    : staticGuide;
  const guide = explainer(file, text);
  return {
    file,
    id: sectionId(file),
    type,
    volume: classify(file, type),
    purpose: filePurpose(file, guide, type),
    ...guide,
  };
}

function intersects(values, start, end) {
  return values.some((line) => line >= start && line <= end);
}

function rangeMetrics(coverage, start, end) {
  if (!coverage) return null;
  const lines = Object.entries(coverage.lines).filter(
    ([line]) => Number(line) >= start && Number(line) <= end,
  );
  const branches = coverage.branches.flatMap((branch) =>
    branch.line >= start && branch.line <= end ? branch.arms : [],
  );
  return {
    covered: lines.filter(([, hits]) => hits > 0).length,
    total: lines.length,
    branchCovered: branches.filter(({ hits }) => hits > 0).length,
    branches: branches.length,
  };
}

function registerCases(chapter, cases, descriptions, sourceCoverage) {
  const original = originalTestPurpose[chapter.file];
  const suite = chapter.file.replace(standalonePrefix, "");
  const suiteGuide = expandedSuites[suite];
  chapter.cases = cases.map((test, index) => {
    const declaration =
      chapter.registrations
        .filter(({ start, end }) => test.line >= start && test.line <= end)
        .sort((a, b) => b.start - a.start)[0] ??
      chapter.registrations.find(({ label }) => label === test.name);
    if (!declaration)
      throw new Error(
        "Cannot locate the recorded test in " +
          chapter.file +
          ": " +
          test.fullName,
      );
    const checked = originalChecks
      .filter(([file]) => file === chapter.file)
      .map(([, source]) => source);
    checked.push(...(suiteGuide?.targets ?? []));
    for (const [file, pattern, target] of expandedCaseChecks) {
      if (file === suite && pattern.test(test.fullName)) checked.push(target);
    }
    for (const [file, lines, targets, caseFilter] of checks) {
      if (
        standalonePrefix + file !== chapter.file ||
        !lines.includes(declaration.start)
      )
        continue;
      if (!caseFilter || test.fullName.includes(caseFilter))
        checked.push(...targets);
    }
    if (suiteGuide && checked.length === 0)
      throw new Error(
        "No direct-test association for " + suite + ": " + test.fullName,
      );
    return {
      ...test,
      index,
      declaration: declaration.start,
      end: declaration.end,
      id: "case-" + (index + 1),
      intent:
        original?.[index] ??
        descriptions[chapter.file + ":" + declaration.start] ??
        test.name + ".",
      checked: [...new Set(checked)],
      touched: Object.entries(test.measured)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([file, lines]) => ({
          file,
          lines,
          total: sourceCoverage[file]?.totals.lines.total ?? 0,
          metrics: Object.fromEntries(
            ["statements", "functions", "branches"].map((metric) => [
              metric,
              {
                covered: test.caseMetrics[file][metric].covered,
                total: sourceCoverage[file]?.totals[metric].total ?? 0,
              },
            ]),
          ),
        })),
      touchedLines: Object.values(test.measured).reduce(
        (total, lines) => total + lines.length,
        0,
      ),
    };
  });
}

async function makeReference(coverage) {
  const scope = inventory();
  const evidence = coverage ?? (await readCoverage(scope));
  const descriptions = previousDescriptions();
  const chapters = [
    ...scope.source.map((file) => makeChapter(file, "source")),
    ...scope.tests.map((file) => makeChapter(file, "test")),
    ...scope.support.map((file) => makeChapter(file, "support")),
  ];
  const lookup = Object.fromEntries(
    chapters.map((chapter) => [chapter.file, chapter]),
  );
  for (const test of scope.tests)
    registerCases(
      lookup[test],
      evidence.perSuite[test],
      descriptions,
      evidence.perFile,
    );
  for (const suite of scope.tests) {
    for (const test of lookup[suite].cases) {
      for (const file of test.checked) {
        if (lookup[file]?.type !== "source")
          throw new Error("Unknown source " + file + " in " + suite);
      }
    }
  }
  for (const chapter of chapters.filter((file) => file.type === "source")) {
    const coverage = evidence.perFile[chapter.file];
    const direct = [];
    for (const suite of scope.tests) {
      for (const test of lookup[suite].cases) {
        if (test.checked.includes(chapter.file)) {
          direct.push({
            suite,
            index: test.index,
            lines: test.measured[chapter.file] ?? [],
          });
        }
      }
    }
    chapter.direct = direct;
    chapter.executedBy = (evidence.executedBy[chapter.file] ?? []).sort(
      (a, b) => a.suite.localeCompare(b.suite) || a.index - b.index,
    );
    chapter.totals = coverage?.totals ?? null;
    chapter.lineHits = coverage?.lines ?? {};
    chapter.untaken = (coverage?.branches ?? []).filter(({ arms }) =>
      arms.some(({ hits }) => !hits),
    );
    chapter.functions = chapter.units.map((unit) => ({
      ...unit,
      coverage: rangeMetrics(coverage, unit.start, unit.end),
      observed: chapter.executedBy
        .filter(({ lines }) => intersects(lines, unit.start, unit.end))
        .map(({ suite, index }) => ({ suite, index })),
    }));
  }

  for (const flow of workflows) {
    if (!lookup[flow.source]?.functions.some(({ name }) => name === flow.unit))
      throw new Error("Workflow function missing: " + flow.unit);
    if (
      !lookup[flow.suite]?.cases.some(
        ({ declaration }) => declaration === flow.test,
      )
    )
      throw new Error(
        "Workflow test missing at " + flow.suite + ":" + flow.test,
      );
  }
  const model = {
    metadata: {
      caseCount: evidence.caseCount,
      suiteCount: evidence.suiteCount,
      sourceCount: scope.source.length,
      sourceLines: scope.source.reduce(
        (total, file) => total + lookup[file].lines.length,
        0,
      ),
      measuredSourceFiles: Object.keys(evidence.perFile).length,
      totals: evidence.totals,
      inputs: fingerprints([...scope.source, ...scope.tests, ...scope.support]),
      coverageFolder: evidence.coverageFolder,
    },
    volumes,
    workflows,
    chapters,
  };
  fs.mkdirSync(build, { recursive: true });
  fs.writeFileSync(
    path.join(build, "reference-model.json"),
    JSON.stringify(model),
  );
  return model;
}

module.exports = { makeReference };
