/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
jest.mock("@/components/navbar", () => ({ Navbar: () => null }));
jest.mock("@/components/footer", () => ({ Footer: () => null }));
jest.mock("sonner", () => ({ toast: { success: jest.fn() } }));

const { createElement: h } = require("react");
const { fireEvent, screen } = require("@testing-library/dom");
const ContactPage = require("@/app/contact/page").default;
const { toast } = require("sonner");
const { act, render } = require("../../../support/render.cjs");

const labels = { name: "نام", email: "ایمیل", message: "پیام" };
const valid = {
  name: "Nila Studio",
  email: "contact@example.org",
  message: "Can I extend my rental by one day?",
};
const submitButton = () => screen.getByRole("button", { name: "ارسال پیام" });
const field = (name) => screen.getByLabelText(labels[name]);

async function fill(values) {
  await act(async () => {
    for (const [name, value] of Object.entries(values)) {
      fireEvent.change(field(name), { target: { value } });
    }
  });
}

const submit = () =>
  act(async () => {
    fireEvent.submit(submitButton().form);
  });

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

test.each([
  ["a rental question", valid],
  [
    "minimum name and message length",
    { name: "Ab", email: "a@b.co", message: "0123456789" },
  ],
])("shows the pending and confirmation states for %s", async (_, values) => {
  await render(h(ContactPage));
  await fill(values);
  await submit();
  expect(submitButton().disabled).toBe(true);
  expect(toast.success).not.toHaveBeenCalled();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(600);
  });
  expect(submitButton().disabled).toBe(false);
  expect(screen.getByText("ممنون — پیام شما ارسال شد.")).toBeTruthy();
  expect(toast.success).toHaveBeenCalledTimes(1);
  for (const name of Object.keys(values)) expect(field(name).value).toBe("");
});

test.each([
  ["name", "A", "نام باید حداقل ۲ حرف باشد"],
  ["email", "broken", "یک ایمیل معتبر وارد کنید"],
  ["message", "too short", "پیام باید حداقل ۱۰ کاراکتر باشد"],
])(
  "shows the %s validation error and allows correction",
  async (name, value, error) => {
    await render(h(ContactPage));
    await fill({ ...valid, [name]: value });
    await submit();
    expect(screen.getByText(error)).toBeTruthy();
    expect(field(name).value).toBe(value);
    expect(submitButton().disabled).toBe(false);
    expect(toast.success).not.toHaveBeenCalled();
    await fill({ [name]: valid[name] });
    await submit();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(600);
    });
    expect(screen.queryByText(error)).toBeNull();
    expect(toast.success).toHaveBeenCalledTimes(1);
  },
);
