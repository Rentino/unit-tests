/* eslint-disable @typescript-eslint/no-require-imports -- Jest loads environments as CommonJS. */
const {
  TestEnvironment,
} = require("../../../backend/node_modules/jest-environment-node");
const { withCoverage } = require("./record-coverage.cjs");

module.exports = withCoverage(TestEnvironment);
