/* eslint-disable @typescript-eslint/no-require-imports -- The guide builder runs under Node CommonJS. */
const assert = require("node:assert/strict");
const ts = require("typescript");
const { workflows, methods, purposes } = require("./behavior-notes.cjs");

const branchTypes = {
  if: "If statement",
  "cond-expr": "Conditional expression",
  "binary-expr": "Logical expression",
  "default-arg": "Default value",
  switch: "Switch",
};
const compact = (text) => text.replace(/\s+/g, " ").trim();
function shorten(text, limit = 110) {
  const value = compact(text);
  return value.length <= limit ? value : value.slice(0, limit - 1) + "…";
}

function sourceDetails(chapter) {
  const file = ts.createSourceFile(
    chapter.file,
    chapter.lines.map(({ text }) => text).join("\n"),
    ts.ScriptTarget.Latest,
    true,
  );
  const candidates = new Map();
  const modules = [];
  const delegates = [];
  const routes = [];
  const name = (node) => node.getText(file);
  function visit(node) {
    let type;
    if (ts.isIfStatement(node)) type = "if";
    if (ts.isConditionalExpression(node)) type = "cond-expr";
    if (ts.isSwitchStatement(node)) type = "switch";
    if (
      ts.isBinaryExpression(node) &&
      /^(?:&&|\|\||\?\?)$/.test(name(node.operatorToken))
    )
      type = "binary-expr";
    if ((ts.isParameter(node) || ts.isBindingElement(node)) && node.initializer)
      type = "default-arg";
    if (type) {
      const { line, character } = file.getLineAndCharacterOfPosition(
        node.getStart(file),
      );
      const key = type + ":" + (line + 1) + ":" + character;
      if (!candidates.has(key)) candidates.set(key, []);
      candidates.get(key).push(node);
    }
    if (
      ts.isCallExpression(node) &&
      name(node.expression) === "Module" &&
      node.arguments[0] &&
      ts.isObjectLiteralExpression(node.arguments[0])
    ) {
      for (const prop of node.arguments[0].properties) {
        if (
          !ts.isPropertyAssignment(prop) ||
          !ts.isArrayLiteralExpression(prop.initializer)
        )
          continue;
        if (!prop.initializer.elements.length) continue;
        modules.push([
          name(prop.name),
          prop.initializer.elements.map(name).join(", "),
        ]);
      }
    }
    if (
      ts.isCallExpression(node) &&
      name(node.expression) === "Controller" &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      routes.push(node.arguments[0].text);
    }
    if (ts.isCallExpression(node)) {
      const called = name(node.expression);
      if (/^this\.[a-zA-Z]+Service\.[a-zA-Z]+$/.test(called))
        delegates.push(called.slice(5));
    }
    ts.forEachChild(node, visit);
  }

  if (/\.(?:tsx?|desabled)$/.test(chapter.file)) visit(file);

  const snippet = (loc) => {
    if (loc.start.line < 1) return "";
    const line = chapter.lines[loc.start.line - 1]?.text ?? "";
    const end =
      loc.start.line === loc.end.line
        ? (loc.end.column ?? line.length)
        : line.length;
    return shorten(line.slice(loc.start.column ?? 0, end));
  };
  const offset = ({ line, column }) =>
    file.getLineStarts()[line - 1] + (column ?? 0);
  const startsWithin = (node, arm) => {
    const point = offset(arm.loc.start);
    return point >= node.getStart(file) && point < node.getEnd();
  };

  const describeDecision = (decision) => {
    const { loc, type, arms } = decision;
    const found =
      candidates.get(type + ":" + loc.start.line + ":" + loc.start.column) ??
      [];
    const targetEnd = offset(loc.end);
    const node = found.reduce(
      (best, candidate) =>
        !best ||
        Math.abs(candidate.end - targetEnd) < Math.abs(best.end - targetEnd)
          ? candidate
          : best,
      null,
    );
    let expression = snippet(loc);
    if (node && type === "if") expression = shorten(name(node.expression));
    if (node && type === "cond-expr")
      expression = shorten(name(node.condition));
    if (node && type === "switch") expression = shorten(name(node.expression));
    if (node && type === "default-arg") expression = shorten(name(node.name));
    return {
      ...decision,
      kind: branchTypes[type] ?? type,
      expression,
      arms: arms.map((arm, index) => {
        let meaning =
          type === "binary-expr"
            ? "Evaluates operand " + (index + 1)
            : "Mapped path " + (index + 1);
        let excerpt = snippet(arm.loc);
        if (node && type === "if") {
          if (node.elseStatement && startsWithin(node.elseStatement, arm)) {
            meaning = "Runs the else body";
          } else if (
            startsWithin(node.thenStatement, arm) ||
            (arms.length === 1 && offset(arm.loc.start) === node.getStart(file))
          ) {
            meaning = "Runs the if body when the condition holds";
          }
        }
        if (node && type === "cond-expr") {
          if (startsWithin(node.whenTrue, arm))
            meaning = "Selects the true expression";
          if (startsWithin(node.whenFalse, arm))
            meaning = "Selects the false expression";
        }
        if (node && type === "switch") {
          const item = node.caseBlock.clauses.find((clause) =>
            startsWithin(clause, arm),
          );
          if (item) {
            meaning = ts.isCaseClause(item)
              ? "Matches case " + shorten(name(item.expression), 55)
              : "Matches the default case";
          }
        }
        if (type === "default-arg") meaning = "Evaluates the default value";
        if (
          !excerpt ||
          excerpt === expression ||
          (meaning.startsWith("Runs the if body") && excerpt.startsWith("if ("))
        )
          excerpt = "";
        return { ...arm, meaning, excerpt };
      }),
    };
  };

  return {
    describeDecision,
    wiring: modules.length
      ? "Nest wiring for " +
        modules.map(([key, names]) => key + " (" + names + ")").join(", ") +
        "."
      : "",
    delegation:
      routes.length && delegates.length
        ? "Handles the " +
          (routes[0] || "/") +
          " route and forwards requests to " +
          [...new Set(delegates)].join(", ") +
          "."
        : "",
  };
}

function testTools(chapter) {
  const text = chapter.lines.map(({ text }) => text).join("\n");
  const browser = chapter.file.startsWith(
    "comment-unit-tests/frontend/browser/",
  );
  return [
    "Jest",
    browser ? "jsdom" : "Node.js",
    ...[
      [/@testing-library\/dom/, "DOM Testing Library"],
      [/support\/render\.cjs/, "React act"],
      [/react-dom\/server/, "React DOM Server"],
      [/class-transformer/, "class-transformer"],
      [/class-validator/, "class-validator"],
      [/require\(["']rxjs["']\)|from ["']rxjs["']/, "RxJS"],
      [/mockTransactions|(?:const|let) prisma\s*=/, "Prisma test doubles"],
      [/jest\.useFakeTimers\(/, "Jest fake timers"],
    ]
      .filter(([pattern]) => pattern.test(text))
      .map(([, label]) => label),
  ];
}

function clipTestLabel(label) {
  const [headline] = label.split("\n    at ");
  return shorten(headline, 230);
}

function makeBehaviorGuide(reference, branchEvidence, manifest) {
  assert.deepEqual(
    manifest.metadata.inputs,
    reference.metadata.inputs,
    "Rebuild the detailed reference before building the companion guide",
  );
  const chapterByFile = new Map(
    reference.chapters.map((chapter) => [chapter.file, chapter]),
  );
  const paths = new Map(
    manifest.chapters.map((chapter) => [chapter.file, chapter]),
  );
  const sectionTitles = new Map(
    reference.volumes.filter(([key]) => key !== "tests"),
  );
  const expectedCases = [];
  const suites = reference.chapters
    .filter(({ type }) => type === "test")
    .map((chapter) => {
      const links = paths.get(chapter.file);
      assert.equal(links.cases.length, chapter.cases.length, chapter.file);
      const cases = chapter.cases.map((item, index) => {
        if (item.expectedFailure) expectedCases.push(links.cases[index]);
        return {
          id: item.id,
          title: clipTestLabel(item.fullName),
          intent: clipTestLabel(item.intent),
          sourceLine: item.declaration,
          detail: links.cases[index],
          checked: item.checked,
          expectedFailure: item.expectedFailure,
        };
      });
      return {
        file: chapter.file,
        id: chapter.id,
        detail: links.chapter,
        purpose: chapter.purpose.startsWith("This suite registers")
          ? ""
          : chapter.purpose,
        tools: testTools(chapter),
        cases,
      };
    });
  const suiteByFile = new Map(suites.map((suite) => [suite.file, suite]));
  const modules = reference.chapters
    .filter(({ type }) => type === "source")
    .map((chapter) => {
      const source = sourceDetails(chapter);
      const decisions = (branchEvidence[chapter.file] ?? [])
        .map(source.describeDecision)
        .sort(
          (a, b) =>
            a.loc.start.line - b.loc.start.line ||
            a.loc.start.column - b.loc.start.column,
        );
      const direct = new Set(
        chapter.direct.map(({ suite, index }) => suite + ":" + index),
      );
      const observed = new Set(
        chapter.executedBy.map(({ suite, index }) => suite + ":" + index),
      );
      const directSuites = {};
      for (const entry of chapter.direct)
        (directSuites[entry.suite] ??= []).push(entry);
      const observedOnly = chapter.executedBy.filter(
        ({ suite, index }) => !direct.has(suite + ":" + index),
      );
      const unitOwner = (decision) =>
        chapter.functions
          .filter(
            ({ start, end }) =>
              decision.loc.start.line >= start &&
              decision.loc.start.line <= end,
          )
          .sort((a, b) => a.end - a.start - (b.end - b.start))[0];
      const decisionsByUnit = new Map();
      for (const decision of decisions) {
        const owner = unitOwner(decision);
        if (!decisionsByUnit.has(owner)) decisionsByUnit.set(owner, []);
        decisionsByUnit.get(owner).push(decision);
      }
      for (const decision of decisions) {
        for (const arm of decision.arms) {
          arm.cases.sort(
            (a, b) =>
              Number(direct.has(b.suite + ":" + b.index)) -
                Number(direct.has(a.suite + ":" + a.index)) ||
              a.suite.localeCompare(b.suite) ||
              a.index - b.index,
          );
          for (const entry of arm.cases) {
            assert(
              suiteByFile.get(entry.suite)?.cases[entry.index],
              "Unknown case in branch evidence",
            );
            entry.direct = direct.has(entry.suite + ":" + entry.index);
            observed.add(entry.suite + ":" + entry.index);
          }
        }
      }
      const totals = chapter.totals;
      const arms = decisions.flatMap((decision) => decision.arms);
      assert.equal(arms.length, totals?.branches.total ?? 0, chapter.file);
      assert.equal(
        arms.filter(({ hits }) => hits > 0).length,
        totals?.branches.covered ?? 0,
        chapter.file,
      );
      return {
        file: chapter.file,
        id: chapter.id,
        section: chapter.volume,
        detail: paths.get(chapter.file).chapter,
        purpose:
          purposes[chapter.file] ||
          source.wiring ||
          (chapter.purpose.includes("Nest HTTP controller.") &&
            source.delegation) ||
          chapter.purpose,
        totals,
        functions: chapter.functions.map(
          ({ name, start, end, coverage, observed: cases }, index) => ({
            name,
            start,
            end,
            coverage,
            id: "unit-" + (index + 1),
            decisions: (
              decisionsByUnit.get(chapter.functions[index]) ?? []
            ).map(({ id }) => id),
            cases,
          }),
        ),
        decisions,
        otherDecisions: (decisionsByUnit.get(undefined) ?? []).map(
          ({ id }) => id,
        ),
        directSuites,
        observedOnly,
        directCount: direct.size,
        observedCount: observed.size,
      };
    });
  const moduleByFile = new Map(modules.map((module) => [module.file, module]));
  const examples = workflows.map((workflow, index) => ({
    id: "example-" + (index + 1),
    ...workflow,
    scenarios: workflow.scenarios.map(
      ({ suite, match, path, how, source = workflow.source }) => {
        const sourceModule = moduleByFile.get(source);
        const testSuite = chapterByFile.get(suite);
        assert(
          sourceModule && testSuite?.cases,
          "Unknown source or suite for " + path,
        );
        const cases = testSuite.cases.filter((test) =>
          match.test(test.fullName),
        );
        assert(cases.length, "No matching cases for " + path);
        assert(
          cases.every((test) => test.checked.includes(source)),
          "Scenario is missing a direct association for " + path,
        );
        const examples = new Set(cases.map(({ index }) => index));
        const decisions = sourceModule.decisions.filter(({ arms }) =>
          arms.some(({ cases }) =>
            cases.some(
              (entry) => entry.suite === suite && examples.has(entry.index),
            ),
          ),
        );
        return {
          source,
          suite,
          path,
          how,
          cases: [...examples],
          decisions: decisions.map(({ id }) => id),
        };
      },
    ),
  }));
  const arms = modules.flatMap(({ decisions }) =>
    decisions.flatMap(({ arms }) => arms),
  );
  const reached = arms.filter(({ cases }) => cases.length).length;
  assert.equal(
    suites.reduce((sum, suite) => sum + suite.cases.length, 0),
    reference.metadata.caseCount,
  );
  assert.equal(arms.length, reference.metadata.totals.branches.total);
  return {
    metrics: reference.metadata,
    expectedCases,
    methods,
    examples,
    modules,
    suites,
    sections: [...sectionTitles].map(([id, title]) => ({ id, title })),
    reached,
    aggregateOnly: reference.metadata.totals.branches.covered - reached,
  };
}

module.exports = { makeBehaviorGuide };
