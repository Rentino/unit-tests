/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const path = require("node:path");

const backendModules = path.join(__dirname, "../backend/node_modules");
const shared = {
  rootDir: __dirname,
  moduleDirectories: ["node_modules", backendModules],
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/../src/$1" },
  transform: {
    "^.+\\.tsx?$": [
      require.resolve("ts-jest", { paths: [backendModules] }),
      { tsconfig: path.join(__dirname, "tsconfig.json") },
    ],
  },
  restoreMocks: true,
};

module.exports = {
  projects: [
    {
      ...shared,
      displayName: "node",
      testEnvironment: "node",
      testMatch: [
        "<rootDir>/backend/**/*.test.cjs",
        "<rootDir>/frontend/*.test.cjs",
        "<rootDir>/frontend/node/**/*.test.cjs",
      ],
    },
    {
      ...shared,
      displayName: "browser",
      testEnvironment: "<rootDir>/support/dom-environment.cjs",
      testMatch: ["<rootDir>/frontend/browser/**/*.test.cjs"],
    },
  ],
};
