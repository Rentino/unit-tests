/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const { act } = require("react");
const { createRoot } = require("react-dom/client");

let root;
let container;

async function render(element) {
  if (!root) {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  }
  await act(async () => root.render(element));
  return container;
}

afterEach(async () => {
  if (root) {
    await act(async () => root.unmount());
    container.remove();
    root = undefined;
    container = undefined;
  }
});

module.exports = { act, render };
