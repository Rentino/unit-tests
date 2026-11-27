/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("next/navigation", () => ({ useRouter: jest.fn() }));
jest.mock("@/lib/auth-context", () => ({ useAuth: jest.fn() }));
jest.mock("sonner", () => ({ toast: { success: jest.fn() } }));

const { createElement: h } = require("react");
const { fireEvent, screen } = require("@testing-library/dom");
const RegisterPage =
  require("../../../../src/app/(auth)/register/page").default;
const { act, render } = require("../../../support/render.cjs");
const { ApiRequestError } = require("@/lib/api");
const { registerSchema } = require("@/lib/validations");
const { useAuth } = require("@/lib/auth-context");
const { useRouter } = require("next/navigation");
const { toast } = require("sonner");
const register = jest.fn();
const push = jest.fn();
const form = {
  name: "Test Customer",
  email: "client@example.test",
  password: "Password123",
  confirmPassword: "Password123",
};

async function fill(data = form) {
  const labels = {
    name: "نام کامل",
    email: "ایمیل",
    password: "رمز عبور",
    confirmPassword: "تکرار رمز عبور",
  };
  await act(async () => {
    for (const [key, text] of Object.entries(data))
      fireEvent.change(screen.getByLabelText(labels[key], { exact: true }), {
        target: { value: text },
      });
  });
}
const submit = () =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "ساخت حساب" }));
  });

beforeEach(() => {
  jest.clearAllMocks();
  register.mockReset().mockResolvedValue(undefined);
  useAuth.mockReturnValue({ register });
  useRouter.mockReturnValue({ push });
});

test.each([
  ["مشتری", "CUSTOMER", "/dashboard/customer"],
  ["تأمین‌کننده", "PROVIDER", "/dashboard/provider"],
])("registers the selected %s role", async (label, role, destination) => {
  await render(h(RegisterPage));
  const chosen = screen.getByRole("radio", { name: label });
  await act(async () => {
    fireEvent.click(chosen);
  });
  expect(chosen.getAttribute("aria-checked")).toBe("true");
  await fill();
  await submit();
  expect(register).toHaveBeenCalledWith({ ...form, role });
  expect(push).toHaveBeenCalledWith(destination);
  expect(toast.success).toHaveBeenCalled();
});

test.each([
  [{ confirmPassword: "DoesNotMatch" }],
  [{ email: "invalid" }],
  [{ name: "X" }],
  [{ password: "short", confirmPassword: "short" }],
])("shows validation errors for invalid inputs %#", async (overrides) => {
  await render(h(RegisterPage));
  await fill({ ...form, ...overrides });
  await submit();
  const result = registerSchema.safeParse({
    ...form,
    ...overrides,
    role: "CUSTOMER",
  });
  expect(result.success).toBe(false);
  const firstMessageByField = new Map();
  for (const issue of result.error.issues) {
    if (!firstMessageByField.has(issue.path[0]))
      firstMessageByField.set(issue.path[0], issue.message);
  }
  for (const message of firstMessageByField.values())
    expect(screen.getByText(message)).toBeTruthy();
  expect(register).not.toHaveBeenCalled();
  expect(push).not.toHaveBeenCalled();
});

test.each([
  [new ApiRequestError("Email already exists", 409), "Email already exists"],
  [
    new TypeError("Network error"),
    "خطا در برقراری ارتباط با سرور. دوباره تلاش کنید.",
  ],
])(
  "shows API and connection failures, then clears the error on retry %#",
  async (failure, message) => {
    register.mockRejectedValueOnce(failure);
    await render(h(RegisterPage));
    await fill();
    await submit();
    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(push).not.toHaveBeenCalled();
    await submit();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(push).toHaveBeenCalledWith("/dashboard/customer");
  },
);
