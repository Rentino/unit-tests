/* eslint-disable @typescript-eslint/no-require-imports -- This tool runs under Node CommonJS. */
const ts = require("typescript");

const keywords = new Map([
  [ts.SyntaxKind.EqualsEqualsEqualsToken, "is strictly equal to"],
  [ts.SyntaxKind.ExclamationEqualsEqualsToken, "is strictly different from"],
  [ts.SyntaxKind.EqualsEqualsToken, "is loosely equal to"],
  [ts.SyntaxKind.ExclamationEqualsToken, "is loosely different from"],
  [ts.SyntaxKind.GreaterThanToken, "is greater than"],
  [ts.SyntaxKind.GreaterThanEqualsToken, "is at least"],
  [ts.SyntaxKind.LessThanToken, "is less than"],
  [ts.SyntaxKind.LessThanEqualsToken, "is at most"],
  [ts.SyntaxKind.InKeyword, "is a property of"],
  [ts.SyntaxKind.InstanceOfKeyword, "is an instance of"],
]);
const matcherVerbs = {
  toBe: "expects the same primitive value or object reference as",
  toEqual: "compares the result recursively with",
  toStrictEqual: "compares the exact structure and types with",
  toMatchObject: "checks the listed fields against",
  toHaveBeenCalledWith: "checks that a call had arguments",
  toHaveBeenLastCalledWith: "checks the most recent call arguments against",
  toHaveBeenCalledTimes: "checks the number of calls against",
  toHaveBeenCalled: "checks that a call occurred",
  toHaveLength: "checks the length against",
  toBeInstanceOf: "checks the object type against",
  toThrow: "checks the thrown error against",
  toContain: "checks membership or substring presence for",
  toMatch: "checks the pattern",
  toBeTruthy: "checks that the value is truthy",
  toBeNull: "checks that the value is null",
  toBeUndefined: "checks that the value is undefined",
  toBeDefined: "checks that the value is defined",
};
const callVerbs = {
  map: "projects each element through",
  filter: "retains elements that satisfy",
  find: "returns the first element matching",
  reduce: "combines the elements using",
  some: "checks whether any element matches",
  every: "checks whether all elements match",
  slice: "returns the range specified by",
  join: "joins the elements using",
  replace: "replaces text using",
  includes: "checks for",
  sort: "sorts using",
  push: "appends",
  set: "stores",
  get: "reads",
  findUnique: "looks up a record by its unique selector",
  findUniqueOrThrow: "requires a record matching its unique selector",
  findFirst: "looks up the first matching record",
  findMany: "reads rows matching the query",
  aggregate: "calculates aggregates over matching rows",
  count: "counts matching rows",
  create: "creates a record with",
  update: "updates matching data with",
  updateMany: "updates all records matching the filter",
  upsert: "updates an existing match or adds a row",
  delete: "deletes the matching record",
  groupBy: "groups matching rows with",
  $transaction: "runs the database operation as a transaction",
  mockResolvedValue: "makes the mock resolve to",
  mockResolvedValueOnce: "queues one successful mock response",
  mockRejectedValue: "makes the mock reject with",
  mockRejectedValueOnce: "queues one mock rejection",
  mockReturnValue: "makes the mock return",
  mockReturnValueOnce: "queues one return value",
  mockImplementation: "replaces the mock function body with",
};
const compact = (value, limit = 104) => {
  const flat = String(value ?? "")
    .replace(/\s+/gu, " ")
    .trim();
  return flat.length > limit ? flat.slice(0, limit - 3) + "..." : flat;
};

function snippet(node, limit) {
  return node ? compact(node.getText(), limit) : "";
}

function reason(node) {
  if (!node) return "the default value";
  if (ts.isAwaitExpression(node))
    return "the result after awaiting " + snippet(node.expression, 112);
  if (ts.isCallExpression(node)) {
    const method = ts.isPropertyAccessExpression(node.expression)
      ? node.expression.name.text
      : "";
    const argumentsText = node.arguments
      .map((part) => snippet(part, 38))
      .join(", ");
    if (method && callVerbs[method]) {
      const receiver = snippet(node.expression.expression, 46);
      const description =
        "the result of the call on " + receiver + " that " + callVerbs[method];
      return argumentsText
        ? description + " " + compact(argumentsText, 82)
        : "the result of " + snippet(node, 95);
    }
    return (
      "the result of calling " +
      snippet(node.expression, 70) +
      (argumentsText ? " with " + compact(argumentsText, 86) : "")
    );
  }
  if (
    ts.isPrefixUnaryExpression(node) &&
    node.operator === ts.SyntaxKind.ExclamationToken
  ) {
    return snippet(node.operand, 84) + " is falsy";
  }
  if (ts.isBinaryExpression(node)) {
    const kind = node.operatorToken.kind;
    const left = snippet(node.left, 70);
    const right = snippet(node.right, 70);
    if (kind === ts.SyntaxKind.QuestionQuestionToken)
      return left + ", using " + right + " when it is null or undefined";
    if (kind === ts.SyntaxKind.BarBarToken)
      return left + ", or " + right + " when the left value is falsy";
    if (kind === ts.SyntaxKind.AmpersandAmpersandToken)
      return left + ", followed by " + right + " only if it is truthy";
    if (keywords.has(kind))
      return left + " " + keywords.get(kind) + " " + right;
    return snippet(node, 120);
  }
  if (ts.isConditionalExpression(node))
    return (
      snippet(node.whenTrue, 62) +
      " if " +
      snippet(node.condition, 65) +
      ", otherwise " +
      snippet(node.whenFalse, 62)
    );
  if (ts.isNewExpression(node))
    return (
      "a new " +
      snippet(node.expression, 62) +
      (node.arguments?.length
        ? " using " + node.arguments.map((part) => snippet(part, 44)).join(", ")
        : "")
    );
  if (ts.isObjectLiteralExpression(node)) {
    const keys = node.properties.map((p) =>
      p.name
        ? snippet(p.name, 34)
        : ts.isSpreadAssignment(p)
          ? "fields from " + snippet(p.expression, 30)
          : snippet(p, 28),
    );
    return keys.length
      ? "an object with " + compact(keys.join(", "), 130)
      : "an empty object";
  }
  if (ts.isArrayLiteralExpression(node)) {
    const items = node.elements
      .slice(0, 6)
      .map((elt) => snippet(elt, 26))
      .join(", ");
    return node.elements.length
      ? "a list of " +
          node.elements.length +
          " entries (" +
          items +
          (node.elements.length > 6 ? ", ..." : "") +
          ")"
      : "an empty list";
  }
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
    const inputs =
      node.parameters.map((p) => snippet(p.name, 36)).join(", ") ||
      "no arguments";
    const action = ts.isBlock(node.body)
      ? "whose body begins with " + snippet(node.body.statements[0], 87)
      : "that returns " + snippet(node.body, 87);
    return "a callback taking " + inputs + " " + action;
  }
  if (ts.isStringLiteralLike(node)) return "the text " + snippet(node, 95);
  if (ts.isJsxElement(node))
    return (
      "a JSX " +
      snippet(node.openingElement.tagName, 45) +
      " element and its children"
    );
  if (ts.isJsxFragment(node)) return "a JSX fragment grouping the children";
  return snippet(node, 130);
}

function assertion(node) {
  if (
    !ts.isCallExpression(node) ||
    !ts.isPropertyAccessExpression(node.expression)
  )
    return null;
  const property = node.expression;
  if (!/^to[A-Z]/.test(property.name.text)) return null;
  let parent = property.expression;
  const flags = [];
  while (ts.isPropertyAccessExpression(parent)) {
    flags.push(parent.name.text);
    parent = parent.expression;
  }
  if (!ts.isCallExpression(parent) || snippet(parent.expression) !== "expect")
    return null;
  const value = snippet(parent.arguments[0], 90);
  const suffix = flags.includes("resolves")
    ? " when it resolves"
    : flags.includes("rejects")
      ? " when it rejects"
      : "";
  const action =
    matcherVerbs[property.name.text] ??
    "uses " + property.name.text + " to check";
  const args = node.arguments.map((part) => snippet(part, 82)).join(", ");
  return (
    "For " +
    value +
    suffix +
    ", " +
    (flags.includes("not") ? "negates the check that " : "") +
    action +
    (args ? " " + compact(args, 140) : "") +
    "."
  );
}

function registration(node) {
  if (
    !ts.isCallExpression(node) ||
    node.arguments.length < 2 ||
    !ts.isStringLiteralLike(node.arguments[0])
  )
    return null;
  const callee = node.expression;
  const label = node.arguments[0].text;
  if (
    ts.isCallExpression(callee) &&
    /^(test|it)\.each$/.test(snippet(callee.expression))
  )
    return { label, mode: "parameterized" };
  const identifier = snippet(callee);
  if (/^(test|it)(\.failing)?$/.test(identifier))
    return {
      label,
      mode: identifier.endsWith(".failing") ? "expected failure" : "test",
    };
  return null;
}

function attributes(node) {
  return node.attributes.properties
    .slice(0, 5)
    .map((prop) => (prop.name ? snippet(prop.name, 25) : "spread props"))
    .join(", ");
}

function describe(node) {
  const tableCase = registration(node);
  if (tableCase)
    return (
      "Registers the " + tableCase.mode + " case “" + tableCase.label + "”."
    );
  if (ts.isImportDeclaration(node)) {
    const imports = node.importClause;
    return (
      "Loads " +
      (imports
        ? (imports.isTypeOnly ? "the type bindings " : "the bindings ") +
          snippet(imports, 116) +
          " from "
        : "the side effects of ") +
      snippet(node.moduleSpecifier) +
      "."
    );
  }
  if (ts.isExportDeclaration(node))
    return (
      "Re-exports " +
      (snippet(node.exportClause) || "the exported bindings") +
      (node.moduleSpecifier ? " from " + snippet(node.moduleSpecifier) : "") +
      "."
    );
  if (ts.isExportAssignment(node))
    return (
      "Publishes the default export using " + reason(node.expression) + "."
    );
  if (ts.isVariableStatement(node)) {
    return node.declarationList.declarations
      .map(
        (declaration) =>
          (node.modifiers?.some(
            (mod) => mod.kind === ts.SyntaxKind.ExportKeyword,
          )
            ? "Exports "
            : "Defines ") +
          snippet(declaration.name, 85) +
          (declaration.type ? " as " + snippet(declaration.type, 70) : "") +
          (declaration.initializer
            ? " from " + reason(declaration.initializer)
            : "") +
          ".",
      )
      .join(" ");
  }
  if (
    ts.isFunctionDeclaration(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isConstructorDeclaration(node) ||
    ts.isGetAccessorDeclaration(node)
  ) {
    const kind = ts.isConstructorDeclaration(node)
      ? "constructor"
      : ts.isGetAccessorDeclaration(node)
        ? "getter"
        : "function";
    const args =
      node.parameters.map((param) => snippet(param, 42)).join(", ") ||
      "no arguments";
    return (
      "Defines the " +
      kind +
      " " +
      (snippet(node.name, 55) ||
        (kind === "constructor"
          ? "for this class"
          : "at the module boundary")) +
      " with " +
      compact(args, 130) +
      (node.type ? ". Its declared result is " + snippet(node.type, 78) : "") +
      "."
    );
  }
  if (ts.isClassDeclaration(node))
    return (
      "Declares " +
      snippet(node.name) +
      (node.heritageClauses?.length
        ? " with " +
          node.heritageClauses.map((item) => snippet(item, 75)).join(" and ")
        : "") +
      " and groups its handlers or members."
    );
  if (ts.isInterfaceDeclaration(node))
    return (
      "Declares the TypeScript contract " +
      snippet(node.name) +
      " with " +
      node.members.length +
      " declared members."
    );
  if (ts.isTypeAliasDeclaration(node))
    return (
      "Names the TypeScript type " +
      snippet(node.name) +
      " and defines it as " +
      snippet(node.type, 130) +
      "."
    );
  if (ts.isEnumDeclaration(node))
    return (
      "Defines the enum " + snippet(node.name) + " and its supported values."
    );
  if (ts.isDecorator(node))
    return (
      "Applies the " +
      snippet(node.expression, 116) +
      " decorator to the following declaration or member."
    );
  if (ts.isParameter(node))
    return (
      "Declares the argument " +
      snippet(node.name) +
      (node.type ? " as " + snippet(node.type) : "") +
      (node.initializer
        ? " with a default of " + snippet(node.initializer)
        : "") +
      "."
    );
  if (ts.isPropertySignature(node) || ts.isPropertyDeclaration(node)) {
    return (
      "Declares " +
      snippet(node.name) +
      (node.questionToken ? " as optional" : "") +
      (node.type ? " with type " + snippet(node.type, 105) : "") +
      (node.initializer
        ? " and initializes it with " + reason(node.initializer)
        : "") +
      "."
    );
  }
  if (ts.isPropertyAssignment(node))
    return (
      "Sets the " +
      snippet(node.name) +
      " field to " +
      reason(node.initializer) +
      "."
    );
  if (ts.isShorthandPropertyAssignment(node))
    return (
      "Uses the existing " +
      snippet(node.name) +
      " value for the same-named field."
    );
  if (ts.isSpreadAssignment(node) || ts.isSpreadElement(node))
    return (
      "Expands " +
      snippet(node.expression) +
      " into the surrounding " +
      (ts.isSpreadAssignment(node) ? "object" : "list or argument list") +
      "."
    );
  if (ts.isReturnStatement(node))
    return node.expression
      ? "Returns " + reason(node.expression) + " to the caller."
      : "Leaves this function without a return value.";
  if (ts.isThrowStatement(node))
    return "Stops this path by throwing " + reason(node.expression) + ".";
  if (ts.isIfStatement(node)) {
    const condition =
      ts.isBinaryExpression(node.expression) ||
      ts.isPrefixUnaryExpression(node.expression)
        ? reason(node.expression)
        : snippet(node.expression, 105) + " is truthy";
    return "Enters this branch when " + condition + ".";
  }
  if (ts.isSwitchStatement(node))
    return "Selects a branch based on " + snippet(node.expression) + ".";
  if (ts.isCaseClause(node))
    return "Handles the case for " + snippet(node.expression) + ".";
  if (ts.isDefaultClause(node))
    return "Handles values that match none of the listed cases.";
  if (ts.isForOfStatement(node))
    return (
      "Iterates over " +
      snippet(node.expression) +
      ", binding each entry to " +
      snippet(node.initializer) +
      "."
    );
  if (ts.isForInStatement(node))
    return "Iterates over the keys of " + snippet(node.expression) + ".";
  if (ts.isForStatement(node))
    return (
      "Repeats the block while " +
      (snippet(node.condition) || "the loop has not exited") +
      (node.incrementor
        ? ", advancing with " + snippet(node.incrementor)
        : "") +
      "."
    );
  if (ts.isWhileStatement(node))
    return "Repeats the block while " + reason(node.expression) + ".";
  if (ts.isTryStatement(node))
    return "Begins work whose errors can be handled by the surrounding catch or finally block.";
  if (ts.isCatchClause(node))
    return (
      "Handles a thrown error" +
      (node.variableDeclaration
        ? " as " + snippet(node.variableDeclaration.name)
        : "") +
      "."
    );
  if (ts.isBreakStatement(node))
    return "Leaves the current loop or switch branch.";
  if (ts.isContinueStatement(node))
    return "Skips the remaining work for this loop iteration.";
  if (ts.isExpressionStatement(node)) {
    const expression = ts.isAwaitExpression(node.expression)
      ? node.expression.expression
      : node.expression;
    const registered = registration(expression);
    if (registered) return describe(expression);
    const check = assertion(expression);
    if (check) return check;
    if (
      ts.isBinaryExpression(expression) &&
      expression.operatorToken.kind === ts.SyntaxKind.EqualsToken
    )
      return (
        "Assigns " +
        reason(expression.right) +
        " to " +
        snippet(expression.left) +
        "."
      );
    if (ts.isStringLiteralLike(expression) && expression.text === "use client")
      return "Marks the module as a Next.js Client Component boundary.";
    return (
      (ts.isAwaitExpression(node.expression)
        ? "Waits for the result of "
        : "Evaluates ") +
      reason(expression) +
      "."
    );
  }
  if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
    const tag = snippet(node.tagName);
    const fields = attributes(node);
    return (
      "Renders " +
      tag +
      (fields ? " with " + fields : " without explicit props") +
      (ts.isJsxSelfClosingElement(node)
        ? " and no nested children"
        : " around the following children") +
      "."
    );
  }
  if (ts.isJsxClosingElement(node))
    return (
      "Closes the " +
      snippet(node.tagName) +
      " element at the current nesting level."
    );
  if (ts.isJsxAttribute(node)) {
    const assigned =
      node.initializer && ts.isJsxExpression(node.initializer)
        ? node.initializer.expression
        : node.initializer;
    return (
      "Passes the " +
      snippet(node.name) +
      " prop " +
      (assigned ? "as " + reason(assigned) : "as true") +
      "."
    );
  }
  if (ts.isJsxSpreadAttribute(node))
    return "Passes through the props in " + snippet(node.expression) + ".";
  if (ts.isJsxExpression(node) && node.expression)
    return "Evaluates " + reason(node.expression) + " in the JSX tree.";
  if (ts.isCallExpression(node))
    return (
      assertion(node) ??
      "Invokes " +
        snippet(node.expression, 78) +
        (node.arguments.length
          ? " with " +
            compact(
              node.arguments.map((arg) => snippet(arg, 55)).join(", "),
              133,
            )
          : " without arguments") +
        "."
    );
  if (ts.isAwaitExpression(node))
    return "Awaits " + reason(node.expression) + ".";
  if (ts.isNewExpression(node)) return "Constructs " + reason(node) + ".";
  if (ts.isArrowFunction(node))
    return (
      "Defines the callback with inputs " +
      (node.parameters.map((param) => snippet(param.name, 34)).join(", ") ||
        "none") +
      "."
    );
  if (ts.isTemplateSpan(node))
    return (
      "Interpolates the value of " +
      snippet(node.expression) +
      " into the string."
    );
  if (ts.isStringLiteralLike(node))
    return "Supplies the string value " + snippet(node, 110) + ".";
  if (ts.isNumericLiteral(node))
    return (
      "Supplies the number " + snippet(node) + " in the surrounding expression."
    );
  return null;
}

const priority = (node) => {
  if (ts.isDecorator(node)) return 130;
  if (
    ts.isExpressionStatement(node) ||
    ts.isVariableStatement(node) ||
    ts.isImportDeclaration(node) ||
    ts.isExportAssignment(node)
  )
    return 115;
  if (
    ts.isDeclarationStatement(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isConstructorDeclaration(node) ||
    ts.isGetAccessorDeclaration(node)
  )
    return 110;
  if (
    ts.isReturnStatement(node) ||
    ts.isThrowStatement(node) ||
    ts.isIfStatement(node) ||
    ts.isIterationStatement(node, false) ||
    ts.isTryStatement(node) ||
    ts.isCatchClause(node)
  )
    return 105;
  if (
    ts.isJsxOpeningElement(node) ||
    ts.isJsxClosingElement(node) ||
    ts.isJsxSelfClosingElement(node)
  )
    return 100;
  if (
    ts.isJsxAttribute(node) ||
    ts.isPropertyAssignment(node) ||
    ts.isPropertySignature(node) ||
    ts.isPropertyDeclaration(node)
  )
    return 94;
  if (ts.isCallExpression(node) && (registration(node) || assertion(node)))
    return 90;
  return 50;
};

function memberName(node) {
  if (ts.isConstructorDeclaration(node)) return "constructor";
  if (!node.name) return "default";
  return snippet(node.name, 76);
}

function typescriptGuide(filename, text) {
  const kind = filename.endsWith(".tsx")
    ? ts.ScriptKind.TSX
    : filename.endsWith(".ts") || filename.endsWith(".desabled")
      ? ts.ScriptKind.TS
      : filename.endsWith(".json")
        ? ts.ScriptKind.JSON
        : ts.ScriptKind.JS;
  const source = ts.createSourceFile(
    filename,
    text,
    ts.ScriptTarget.Latest,
    true,
    kind,
  );
  const lines = text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
  const candidates = new Map();
  const units = [];
  const registrations = [];
  const imports = [];
  const declarations = [];

  const position = (start) =>
    source.getLineAndCharacterOfPosition(start).line + 1;
  function visit(node, owner = "") {
    const start = position(node.getStart(source));
    const end = position(Math.max(node.getStart(source), node.getEnd() - 1));
    let nextOwner = owner;
    if (ts.isClassDeclaration(node)) nextOwner = memberName(node);
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isConstructorDeclaration(node) ||
      ts.isGetAccessorDeclaration(node) ||
      (ts.isVariableDeclaration(node) &&
        node.initializer &&
        (ts.isArrowFunction(node.initializer) ||
          ts.isFunctionExpression(node.initializer)))
    ) {
      const name = memberName(node);
      const label =
        owner && !ts.isFunctionDeclaration(node) ? owner + "." + name : name;
      const parameters = (
        node.parameters ??
        node.initializer?.parameters ??
        []
      ).map((param) => snippet(param.name));
      units.push({ name: label, start, end, parameters });
    }

    const test = registration(node);
    if (test) registrations.push({ ...test, start, end });
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    )
      imports.push(node.moduleSpecifier.text);
    if (
      node.parent === source &&
      (ts.isClassDeclaration(node) ||
        ts.isFunctionDeclaration(node) ||
        ts.isInterfaceDeclaration(node) ||
        ts.isTypeAliasDeclaration(node))
    )
      declarations.push(memberName(node));
    if (node.parent === source && ts.isVariableStatement(node)) {
      declarations.push(
        ...node.declarationList.declarations.map((value) =>
          snippet(value.name, 66),
        ),
      );
    }

    if (!ts.isSourceFile(node) && !ts.isIdentifier(node) && !ts.isToken(node)) {
      const explanation = describe(node);
      if (explanation) {
        const rank = priority(node);
        const previous = candidates.get(start);
        if (!previous || previous.rank < rank)
          candidates.set(start, { rank, explanation });
      }
    } else if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) {
      if (!candidates.has(start))
        candidates.set(start, { rank: 30, explanation: describe(node) });
    }
    ts.forEachChild(node, (child) => visit(child, nextOwner));
  }
  visit(source);

  const known = (line, number) => {
    const trimmed = line.trim();
    if (!trimmed) return "";
    if (trimmed.startsWith("//"))
      return "Source comment. " + trimmed.slice(2).trim();
    if (/^\{\s*\/\*/.test(trimmed))
      return (
        "JSX comment marking " +
        trimmed.replace(/^\{\s*\/\*|\*\/\s*\}$/g, "").trim() +
        "."
      );
    if (/^(\/\*|\*\/|\*\s)/.test(trimmed))
      return (
        "Documentation comment. " +
        trimmed.replace(/^(\/\*+|\*\/|\*)/, "").trim()
      );
    if (/^[)}\];,>]+[;,]?$/.test(trimmed)) {
      const owner = units
        .filter((unit) => unit.start <= number && unit.end >= number)
        .at(-1);
      return (
        "Closes the current block, list, or expression" +
        (owner ? " within " + owner.name : "") +
        "."
      );
    }
    if (/^}\s*else\b/.test(trimmed))
      return "Starts the branch for the remaining condition.";
    if (/^}\s*finally\b/.test(trimmed))
      return "Starts cleanup that runs after the try or catch path.";
    if (/^\.([\w$]+)(?:<|\()/.test(trimmed))
      return (
        "Continues the previous expression by applying " +
        /^\.([\w$]+)/.exec(trimmed)[1] +
        "."
      );
    if (/^(&&|\|\||\?\?)\s*/.test(trimmed))
      return (
        "Adds the " +
        /^(&&|\|\||\?\?)/.exec(trimmed)[1] +
        " condition or fallback to the value above."
      );
    return null;
  };

  return {
    declarations,
    imports: [...new Set(imports)],
    units,
    registrations,
    lines: lines.map((text, index) => {
      const line = index + 1;
      const candidate = candidates.get(line);
      const trimmed = text.trim();
      const explanation =
        known(text, line) ??
        candidate?.explanation ??
        (/[\u0600-\u06ff]/.test(trimmed)
          ? "Supplies the Persian text on this line to the surrounding string or JSX."
          : /^[\w$-]+(?:\s+[\w$-]+)*[,]?$/.test(trimmed)
            ? "Supplies " +
              compact(trimmed, 92) +
              " to the surrounding declaration or expression."
            : "Continues the preceding expression or declaration with " +
              compact(trimmed, 105) +
              ".");
      return { line, text, explanation };
    }),
  };
}

module.exports = { typescriptGuide };
