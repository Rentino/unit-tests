/* eslint-disable @typescript-eslint/no-require-imports -- Jest loads environments as CommonJS. */
const DomEnvironment = require("../../support/dom-environment.cjs");
const { withCoverage } = require("./record-coverage.cjs");

module.exports = withCoverage(DomEnvironment);
