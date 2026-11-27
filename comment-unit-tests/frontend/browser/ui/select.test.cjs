/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
} = require("@/components/ui/select");
const { act, render } = require("../../../support/render.cjs");

function picker(onValueChange, props) {
  return h(
    Select,
    { onValueChange, ...props },
    h(
      SelectTrigger,
      { "aria-label": "Rental type" },
      h(SelectValue, { placeholder: "Choose gear" }),
    ),
    h(
      SelectContent,
      { position: "popper" },
      h(
        SelectGroup,
        null,
        h(SelectLabel, null, "Camera equipment"),
        h(SelectItem, { value: "lens" }, "Lens"),
        h(SelectSeparator),
        h(SelectItem, { value: "flash" }, "Flash"),
        h(SelectItem, { value: "tripod", disabled: true }, "Tripod"),
      ),
    ),
  );
}

const keyDown = (element, key) =>
  act(async () => {
    fireEvent.keyDown(element, { key });
  });

const originalScroll = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  "scrollIntoView",
);
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: jest.fn(),
  });
});
afterEach(() => {
  if (originalScroll) {
    Object.defineProperty(
      HTMLElement.prototype,
      "scrollIntoView",
      originalScroll,
    );
  } else {
    delete HTMLElement.prototype.scrollIntoView;
  }
});

test.each([
  ["Lens", "lens"],
  ["Flash", "flash"],
])("selects %s from the keyboard and returns focus", async (label, value) => {
  const onValueChange = jest.fn();
  await render(picker(onValueChange, {}));
  const trigger = screen.getByRole("combobox", { name: "Rental type" });
  expect(trigger.textContent).toContain("Choose gear");
  await keyDown(trigger, "Enter");
  const list = within(screen.getByRole("listbox"));
  expect(list.getByText("Camera equipment")).toBeTruthy();
  expect(
    list.getByRole("option", { name: "Tripod" }).getAttribute("aria-disabled"),
  ).toBe("true");
  await keyDown(list.getByRole("option", { name: label }), "Enter");
  expect(onValueChange).toHaveBeenCalledWith(value);
  expect(trigger.textContent).toContain(label);
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

test.each(["Enter", "ArrowDown"])(
  "ignores %s while the select is disabled",
  async (key) => {
    const onValueChange = jest.fn();
    await render(
      picker(onValueChange, { disabled: true, defaultValue: "flash" }),
    );
    const trigger = screen.getByRole("combobox");
    expect(trigger.disabled).toBe(true);
    await keyDown(trigger, key);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onValueChange).not.toHaveBeenCalled();
  },
);
