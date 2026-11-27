/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const { createElement: h } = require("react");
const { screen } = require("@testing-library/dom");
const { act, render } = require("../../support/render.cjs");

jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), post: jest.fn() },
}));
jest.mock("sonner", () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

const { AuthProvider, useAuth } = require("../../../src/lib/auth-context");
const { Button } = require("../../../src/components/ui/button");
const { api } = require("../../../src/lib/api");
const { toast } = require("sonner");

const user = {
  id: "member-1",
  name: "Test Member",
  email: "member@example.test",
  role: "CUSTOMER",
};
let auth;

function Member() {
  auth = useAuth();
  return h(
    "p",
    { role: "status" },
    auth.loading ? "Loading" : (auth.user?.name ?? "Signed out"),
  );
}

function renderProvider() {
  return render(h(AuthProvider, null, h(Member)));
}

beforeEach(() => {
  api.get.mockReset().mockResolvedValue({ data: user });
  api.post.mockReset();
  toast.error.mockClear();
});

test("hydrates the current user from the session on mount", async () => {
  let resolve;
  api.get.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  await renderProvider();
  expect(screen.getByRole("status").textContent).toBe("Loading");
  await act(async () => resolve({ data: user }));
  expect(screen.getByRole("status").textContent).toBe(user.name);
  expect(api.get).toHaveBeenCalledWith("/auth/me");
});

test("signs in a local demo role without making a login request", async () => {
  api.get.mockRejectedValue(new Error("Offline"));
  await renderProvider();
  expect(screen.getByRole("status").textContent).toBe("Signed out");
  await act(async () => auth.demoLogin("PROVIDER"));
  expect(auth.user).toMatchObject({ id: "demo-provider", role: "PROVIDER" });
  expect(screen.getByRole("status").textContent).toBe("تأمین‌کننده نمونه");
  expect(api.post).not.toHaveBeenCalled();
});

test("uses the returned user from a normal login and keeps password confirmation local to the form", async () => {
  api.get.mockRejectedValue(new Error("Signed out"));
  api.post.mockResolvedValue({ data: { user } });
  await renderProvider();
  const credentials = { email: user.email, password: "TestPassword7" };
  await act(async () => {
    await expect(auth.login(credentials)).resolves.toEqual(user);
  });
  expect(api.post).toHaveBeenLastCalledWith("/auth/login", credentials, {
    auth: false,
  });
  expect(auth.user).toEqual(user);

  await act(async () =>
    auth.register({
      ...credentials,
      name: user.name,
      role: user.role,
      confirmPassword: credentials.password,
    }),
  );
  expect(api.post).toHaveBeenLastCalledWith(
    "/auth/register",
    { ...credentials, name: user.name, role: user.role },
    { auth: false },
  );
});

test("clears the local session even when logout fails", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  api.post.mockRejectedValue(new Error("Offline"));
  await renderProvider();
  await act(async () => auth.logout());
  expect(api.post).toHaveBeenCalledWith("/auth/logout");
  expect(screen.getByRole("status").textContent).toBe("Signed out");
  expect(toast.error).toHaveBeenCalled();
});

test("exchanges a Google credential for the returned user and includes cookies", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ data: { user } }));
  await renderProvider();
  await act(async () => auth.googleLogin("unit-test-credential"));
  expect(fetch).toHaveBeenCalledWith(
    expect.stringMatching(/\/auth\/google$/),
    expect.objectContaining({
      method: "POST",
      credentials: "include",
      body: '{"idToken":"unit-test-credential"}',
    }),
  );
  expect(auth.user).toEqual(user);
});

test("adds a loading spinner to a native button and keeps an asChild link as the single child", async () => {
  await render(
    h(
      "div",
      null,
      h(Button, { loading: true }, "Saving"),
      h(
        Button,
        { asChild: true, loading: true },
        h("a", { href: "/gear" }, "View gear"),
      ),
    ),
  );
  const button = screen.getByRole("button", { name: "Saving" });
  const link = screen.getByRole("link", { name: "View gear" });
  expect(button.disabled).toBe(true);
  expect(button.querySelector("svg")).not.toBeNull();
  expect(link.getAttribute("href")).toBe("/gear");
  expect(link.querySelector("svg")).toBeNull();
});
