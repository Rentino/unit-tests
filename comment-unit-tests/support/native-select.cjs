/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const { Children, createElement: h, isValidElement } = require("react");

module.exports = {
  Select: ({ children, value, disabled, onValueChange }) =>
    h(
      "select",
      {
        value,
        disabled,
        onChange: (event) => onValueChange(event.target.value),
      },
      h("option", { value: "", hidden: true }, "Choose"),
      children,
    ),
  SelectContent: ({ children }) =>
    Children.toArray(children).filter(
      (child) => isValidElement(child) && typeof child.type !== "string",
    ),
  SelectItem: ({ value, children }) => h("option", { value }, children),
  SelectTrigger: () => null,
  SelectValue: () => null,
};
