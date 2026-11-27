/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("next/navigation", () => ({
  useRouter: jest.fn(),
  useSearchParams: jest.fn(),
}));
jest.mock("@/lib/auth-context", () => ({ useAuth: jest.fn() }));
jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));
jest.mock("@react-oauth/google", () => {
  const { createElement: h } = require("react");
  return {
    GoogleLogin: ({ onSuccess, onError }) =>
      h(
        "div",
        null,
        h(
          "button",
          { onClick: () => onSuccess({ credential: "fixture" }) },
          "Google sign-in",
        ),
        h(
          "button",
          { onClick: () => onSuccess({}) },
          "Google without credential",
        ),
        h("button", { onClick: onError }, "Google widget failed"),
      ),
  };
});

const { createElement: h } = require("react");
const { fireEvent, screen } = require("@testing-library/dom");
const LoginPage = require("../../../../src/app/(auth)/login/page").default;
const { act, render } = require("../../../support/render.cjs");
const { ApiRequestError } = require("@/lib/api");
const { useAuth } = require("@/lib/auth-context");
const { useRouter, useSearchParams } = require("next/navigation");
const { toast } = require("sonner");
const { loginSchema } = require("@/lib/validations");

const login = jest.fn();
const demoLogin = jest.fn(async (role) => ({ role }));
const googleLogin = jest.fn();
const replace = jest.fn();
const credentials = { email: "client@example.test", password: "Password123" };
const click = (name) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

async function enter(
  email = credentials.email,
  password = credentials.password,
) {
  await act(async () => {
    fireEvent.change(screen.getByLabelText("ایمیل"), {
      target: { value: email },
    });
    fireEvent.change(screen.getByLabelText("رمز عبور"), {
      target: { value: password },
    });
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  login.mockReset().mockResolvedValue({ role: "PROVIDER" });
  googleLogin.mockReset().mockResolvedValue({ role: "CUSTOMER" });
  useAuth.mockReturnValue({ login, demoLogin, googleLogin });
  useRouter.mockReturnValue({ replace });
  useSearchParams.mockReturnValue(new URLSearchParams());
  jest.replaceProperty(process, "env", {
    ...process.env,
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: "test-client",
  });
});

test.each([
  [null, "CUSTOMER", "/dashboard/customer"],
  ["/gear/camera", "PROVIDER", "/gear/camera"],
  ["https://example.test/path", "ADMIN", "/dashboard/admin"],
])(
  "password login navigates using next=%s and role=%s",
  async (next, role, target) => {
    if (next) useSearchParams.mockReturnValue(new URLSearchParams({ next }));
    login.mockResolvedValue({ role });
    await render(h(LoginPage));
    await enter();
    await click("ورود");
    expect(login).toHaveBeenCalledWith(credentials);
    expect(replace).toHaveBeenCalledWith(target);
    expect(toast.success).toHaveBeenCalled();
  },
);

test.each([
  [new ApiRequestError("Incorrect password", 401), "Incorrect password"],
  [
    new TypeError("Network error"),
    "خطا در برقراری ارتباط با سرور. دوباره تلاش کنید.",
  ],
])(
  "shows the password-login error and permits a corrected retry: %s",
  async (failure, message) => {
    login.mockRejectedValueOnce(failure);
    await render(h(LoginPage));
    await enter();
    await click("ورود");
    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(replace).not.toHaveBeenCalled();
    await click("ورود");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(replace).toHaveBeenCalledWith("/dashboard/provider");
  },
);

test.each([
  ["broken-address", credentials.password],
  [credentials.email, ""],
])("rejects invalid form inputs locally %#", async (email, password) => {
  await render(h(LoginPage));
  await enter(email, password);
  await click("ورود");
  const result = loginSchema.safeParse({ email, password });
  expect(result.success).toBe(false);
  for (const issue of result.error.issues)
    expect(screen.getByText(issue.message)).toBeTruthy();
  expect(login).not.toHaveBeenCalled();
});

test.each([
  ["مشتری", "CUSTOMER", null],
  ["تأمین‌کننده", "PROVIDER", null],
  ["مدیر", "ADMIN", "/gear/demo"],
])("demo button %s sets role %s and navigates", async (name, role, next) => {
  if (next) useSearchParams.mockReturnValue(new URLSearchParams({ next }));
  await render(h(LoginPage));
  await click(name);
  expect(demoLogin).toHaveBeenCalledWith(role);
  expect(replace).toHaveBeenCalledWith(
    next ?? "/dashboard/" + role.toLowerCase(),
  );
  expect(login).not.toHaveBeenCalled();
});

test.each([
  [null, "/dashboard/customer"],
  ["/gear/another", "/gear/another"],
])("passes a Google credential and honors next=%s", async (next, target) => {
  if (next) useSearchParams.mockReturnValue(new URLSearchParams({ next }));
  await render(h(LoginPage));
  await click("Google sign-in");
  expect(googleLogin).toHaveBeenCalledWith("fixture");
  expect(replace).toHaveBeenCalledWith(target);
});

test.each([
  [
    "Google without credential",
    "ورود با گوگل ناموفق بود؛ اعتبارنامه‌ای دریافت نشد.",
  ],
  ["Google widget failed", "ورود با گوگل ناموفق بود. دوباره تلاش کنید."],
])("reports a widget error for %s", async (button, message) => {
  await render(h(LoginPage));
  await click(button);
  expect(screen.getByRole("alert").textContent).toBe(message);
  expect(toast.error).toHaveBeenCalledWith(message);
  expect(googleLogin).not.toHaveBeenCalled();
});

test.each([
  [new ApiRequestError("Account unavailable", 403), "Account unavailable"],
  [new Error("Exchange network error"), "Exchange network error"],
  [null, "ورود با گوگل ناموفق بود. دوباره تلاش کنید."],
])("handles Google exchange failure %#", async (failure, message) => {
  googleLogin.mockRejectedValue(failure);
  await render(h(LoginPage));
  await click("Google sign-in");
  expect(screen.getByRole("alert").textContent).toBe(message);
  expect(toast.error).toHaveBeenCalledWith(message);
  expect(replace).not.toHaveBeenCalled();
});

test("hides the Google widget when no client ID is configured", async () => {
  delete process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  await render(h(LoginPage));
  expect(screen.queryByRole("button", { name: "Google sign-in" })).toBeNull();
});
