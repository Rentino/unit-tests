/* eslint-disable @typescript-eslint/no-require-imports -- This tool runs under Node CommonJS. */
const postcss = require("postcss");

function cssLines(file, text) {
  const remarks = new Map();
  const tree = postcss.parse(text, { from: file });
  tree.walk((node) => {
    const line = node.source.start.line;
    if (node.type === "atrule") {
      const explanations = {
        import:
          "Loads the stylesheet " + node.params + " before the local rules.",
        theme:
          "Declares Tailwind theme variables for utilities. The inline option keeps the referenced values available at the usage site.",
        media:
          "Applies the contained rules only when the media query " +
          node.params +
          " matches.",
        keyframes: "Defines the animation timeline " + node.params + ".",
        "custom-variant":
          "Defines a Tailwind variant using " + node.params + ".",
      };
      remarks.set(
        line,
        explanations[node.name] ??
          "Applies the CSS at-rule @" +
            node.name +
            " with " +
            node.params +
            ".",
      );
    } else if (node.type === "rule") {
      remarks.set(
        line,
        (remarks.get(line) ?? "") +
          " Begins the rule for " +
          node.selector +
          ".",
      );
    } else if (node.type === "decl") {
      const target = node.prop.startsWith("--")
        ? "Defines the custom property "
        : "Sets the rendered ";
      remarks.set(
        line,
        (remarks.has(line) ? remarks.get(line) + " " : "") +
          target +
          node.prop +
          " to " +
          node.value +
          (node.important ? " with important priority" : "") +
          ".",
      );
    }
  });
  return remarks;
}

function prismaExplanation(line, inBlock) {
  let match = /^(\w+)\s+(\w+)\s*\{$/.exec(line);
  if (match)
    return "Opens the Prisma " + match[1] + " " + match[2] + " declaration.";
  match = /^(\w+)\s*=\s*(.+)$/.exec(line);
  if (match)
    return (
      "Configures " +
      match[1] +
      " as " +
      match[2] +
      (match[2].startsWith("env(")
        ? ", resolved from the environment at runtime"
        : "") +
      "."
    );
  if (/^@@/.test(line))
    return "Adds the model-wide constraint or index described by " + line + ".";
  if (inBlock === "enum" && /^\w+$/.test(line))
    return "Allows " + line + " as an enum value.";
  match = /^(\w+)\s+(\w+)(\?|\[\])?\s*(.*)$/.exec(line);
  if (match) {
    const modifiers = [
      match[3] === "?"
        ? "optional"
        : match[3] === "[]"
          ? "a collection"
          : "required",
      match[4].includes("@id") ? "primary identifier" : "",
      match[4].includes("@unique") ? "unique" : "",
      match[4].includes("@relation") ? "relation to " + match[2] : "",
      match[4].includes("@updatedAt") ? "maintained when a record changes" : "",
      match[4].includes("@db.Date") ? "stored as a calendar date" : "",
    ]
      .filter(Boolean)
      .join(", ");
    return (
      "Declares " +
      match[1] +
      " as " +
      match[2] +
      " (" +
      modifiers +
      ")" +
      (match[4] ? " with " + match[4] : "") +
      "."
    );
  }
  return "Continues the Prisma declaration.";
}

function sqlExplanation(line) {
  const [statement] = line.split(/\s+/);
  if (/^CREATE TYPE/.test(line))
    return "Creates the named PostgreSQL enum and restricts the type to the listed values.";
  if (/^CREATE TABLE/.test(line))
    return "Creates the table whose columns and constraints follow.";
  if (/^CREATE UNIQUE INDEX/.test(line))
    return "Creates a unique index so the indexed column or combination cannot be duplicated.";
  if (/^CREATE INDEX/.test(line))
    return "Creates an index for queries on the listed columns.";
  if (/^CREATE DATABASE/.test(line))
    return "Creates the named test database with the declared owner during PostgreSQL initialization.";
  if (/^ALTER TABLE.*FOREIGN KEY/.test(line))
    return "Adds the foreign-key relationship and applies the stated update and delete rules.";
  if (/^CONSTRAINT.*PRIMARY KEY/.test(line))
    return "Makes the listed column the table’s primary key.";
  if (/^"[^"]+"\s/.test(line)) {
    const [, name, type] = /^"([^"]+)"\s+(.+)$/.exec(line);
    return (
      "Defines the " +
      name +
      " column with " +
      type.replace(/,$/, "") +
      (type.includes("NOT NULL") ? "." : " and permits SQL NULL.")
    );
  }
  return "Continues the " + statement + " SQL declaration.";
}

function staticGuide(file, input) {
  const extension = file.slice(file.lastIndexOf(".") + 1);
  const css = extension === "css" ? cssLines(file, input) : new Map();
  const lines = input.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
  let block = "";
  const declarations = [];
  return {
    declarations,
    imports: [],
    units: [],
    registrations: [],
    lines: lines.map((text, index) => {
      const line = index + 1;
      const trimmed = text.trim();
      let explanation = "";
      if (!trimmed) return { line, text, explanation };
      if (
        /^(\/\/|--|#|\/\*|\*)/.test(trimmed) &&
        !(extension === "css" && css.has(line))
      ) {
        explanation =
          "Source comment. " +
          trimmed
            .replace(/^(\/\/|--|#|\/\*+|\*)\s*/, "")
            .replace(/\s*\*\/$/, "");
      } else if (/^[});]+$/.test(trimmed)) {
        explanation =
          "Closes the preceding " +
          (block || (extension === "css" ? "CSS rule" : "declaration")) +
          ".";
        block = "";
      } else if (extension === "prisma") {
        const kind = /^(generator|datasource|enum|model)\s+(\w+)/.exec(trimmed);
        if (kind) {
          block = kind[1];
          declarations.push(kind[2]);
        }
        explanation = prismaExplanation(trimmed, block);
      } else if (extension === "sql") {
        const table = /^CREATE (?:TABLE|TYPE|DATABASE)\s+("?[\w]+"?)/.exec(
          trimmed,
        );
        if (table) declarations.push(table[1]);
        explanation = sqlExplanation(trimmed);
      } else if (extension === "css") {
        explanation =
          css.get(line)?.trim() ??
          "Continues the CSS expression on the preceding line.";
      } else {
        explanation = "Records the migration tool setting " + trimmed + ".";
      }
      return { line, text, explanation };
    }),
  };
}

module.exports = { staticGuide };
