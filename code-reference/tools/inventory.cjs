/* eslint-disable @typescript-eslint/no-require-imports -- This tool runs under Node CommonJS. */
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

const repository = path.resolve(__dirname, "../../..");
const reference = path.resolve(__dirname, "..");
const build = path.join(reference, ".build");

function relative(file) {
  return path.relative(repository, file).replaceAll("\\", "/");
}

function walk(folder) {
  return fs
    .readdirSync(path.join(repository, folder), { withFileTypes: true })
    .flatMap((entry) => {
      const target = folder + "/" + entry.name;
      return entry.isDirectory() ? walk(target) : [target];
    });
}

function inventory() {
  const extra = [
    "next.config.ts",
    "src/middleware.ts.desabled",
    "backend/docker/init-db.sql",
    ...walk("backend/prisma").filter((file) =>
      /\.(ts|prisma|sql|toml)$/.test(file),
    ),
  ];
  const source = [
    ...walk("src").filter((file) => /\.(tsx?|css)$/.test(file)),
    ...walk("backend/src").filter(
      (file) => /\.ts$/.test(file) && !file.endsWith(".spec.ts"),
    ),
    ...extra,
  ].sort();
  const tests = [
    ...walk("backend/src").filter((file) => file.endsWith(".spec.ts")),
    ...walk("comment-unit-tests/backend").filter((file) =>
      file.endsWith(".test.cjs"),
    ),
    ...walk("comment-unit-tests/frontend").filter((file) =>
      file.endsWith(".test.cjs"),
    ),
  ].sort();
  const support = [
    ...walk("comment-unit-tests/support"),
    "comment-unit-tests/package.json",
    "comment-unit-tests/jest.config.cjs",
    "comment-unit-tests/tsconfig.json",
    "backend/jest.config.js",
    "comment-unit-tests/code-reference/jest.reference.cjs",
    "comment-unit-tests/code-reference/run-tests.cjs",
    "comment-unit-tests/code-reference/tools/record-coverage.cjs",
    "comment-unit-tests/code-reference/tools/node-environment.cjs",
    "comment-unit-tests/code-reference/tools/browser-environment.cjs",
  ].sort();
  return { source, tests, support };
}

function fingerprints(files) {
  return Object.fromEntries(
    [...files].sort().map((file) => [
      file,
      createHash("sha256")
        .update(fs.readFileSync(path.join(repository, file)))
        .digest("hex"),
    ]),
  );
}

module.exports = {
  repository,
  reference,
  build,
  relative,
  inventory,
  fingerprints,
};
