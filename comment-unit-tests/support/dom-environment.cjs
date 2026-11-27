/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const {
  TestEnvironment,
} = require("../../backend/node_modules/jest-environment-node");
const { JSDOM } = require("jsdom");

module.exports = class DomEnvironment extends TestEnvironment {
  async setup() {
    await super.setup();
    this.dom = new JSDOM("", {
      url: "http://localhost/",
      pretendToBeVisual: true,
    });
    const { window } = this.dom;

    Object.assign(this.global, {
      window,
      document: window.document,
      Event: window.Event,
      CustomEvent: window.CustomEvent,
      EventTarget: window.EventTarget,
      IS_REACT_ACT_ENVIRONMENT: true,
    });
    for (const name of Object.getOwnPropertyNames(window)) {
      if (!(name in this.global)) {
        Object.defineProperty(this.global, name, {
          configurable: true,
          get: () => window[name],
        });
      }
    }
  }

  async teardown() {
    this.dom?.window.close();
    await super.teardown();
  }
};
