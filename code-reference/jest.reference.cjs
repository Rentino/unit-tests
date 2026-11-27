/* eslint-disable @typescript-eslint/no-require-imports -- Jest loads this configuration as CommonJS. */
const path = require("node:path");
const standalone = require("../jest.config.cjs");

const rootDir = path.resolve(__dirname, "../..");
const [node, browser] = standalone.projects;
const shared = {
  rootDir,
  roots: ["<rootDir>"],
  modulePathIgnorePatterns: [
    "<rootDir>/.next/",
    "<rootDir>/_archive/",
    "<rootDir>/backend/dist/",
    "<rootDir>/comment-unit-tests/code-reference/.build/",
    "<rootDir>/comment-unit-tests/code-reference/output/",
  ],
  moduleDirectories: node.moduleDirectories,
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1" },
  transform: node.transform,
  restoreMocks: true,
};

module.exports = {
  rootDir,
  coverageProvider: "babel",
  coverageDirectory: path.join(__dirname, ".build", "coverage"),
  coverageReporters: ["json", "json-summary", "text-summary"],
  collectCoverageFrom: [
    "src/**/*.{ts,tsx}",
    "backend/src/**/*.ts",
    "backend/prisma/seed.ts",
    "next.config.ts",
    "!**/*.spec.ts",
    "!**/*.d.ts",
  ],
  projects: [
    {
      ...shared,
      displayName: "standalone-node",
      testEnvironment:
        "<rootDir>/comment-unit-tests/code-reference/tools/node-environment.cjs",
      testMatch: [
        "<rootDir>/comment-unit-tests/backend/**/*.test.cjs",
        "<rootDir>/comment-unit-tests/frontend/*.test.cjs",
        "<rootDir>/comment-unit-tests/frontend/node/**/*.test.cjs",
      ],
    },
    {
      ...shared,
      displayName: "standalone-dom",
      testEnvironment:
        "<rootDir>/comment-unit-tests/code-reference/tools/browser-environment.cjs",
      testMatch: browser.testMatch.map((pattern) =>
        pattern.replace("<rootDir>/", "<rootDir>/comment-unit-tests/"),
      ),
    },
    {
      ...shared,
      displayName: "backend-original",
      moduleNameMapper: { "^@/(.*)$": "<rootDir>/backend/src/$1" },
      testEnvironment:
        "<rootDir>/comment-unit-tests/code-reference/tools/node-environment.cjs",
      testMatch: ["<rootDir>/backend/src/**/*.spec.ts"],
    },
  ],
};
