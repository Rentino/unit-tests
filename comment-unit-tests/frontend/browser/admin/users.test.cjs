/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), patch: jest.fn() },
}));
jest.mock("@/components/ui/select", () =>
  require("../../../support/native-select.cjs"),
);
jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const AdminUsers = require("@/app/dashboard/admin/users/page").default;
const { ApiRequestError, api } = require("@/lib/api");
const { platformUsers } = require("@/lib/content");
const { toast } = require("sonner");
const { act, render } = require("../../../support/render.cjs");

const alice = {
  id: "alice",
  name: "Alice Stone",
  email: "lens@example.org",
  role: "PROVIDER",
  status: "ACTIVE",
  createdAt: "2026-07-01",
};
const bob = {
  id: "bob",
  name: "Bob Studio",
  email: "bob@example.org",
  role: "CUSTOMER",
  status: "SUSPENDED",
};
const admin = { id: "admin", role: "ADMIN", status: "ACTIVE" };
const click = (element) =>
  act(async () => {
    fireEvent.click(element);
  });
const change = (element, value) =>
  act(async () => {
    fireEvent.change(element, { target: { value } });
  });
const button = (name) => screen.getByRole("button", { name });
const row = (name) => within(screen.getByText(name).closest("tr"));

beforeEach(() => {
  jest.resetAllMocks();
  api.get.mockResolvedValue({ data: [alice, bob, admin] });
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});

test.each([
  ["مسدود کردن", alice, "SUSPENDED", "فعال کردن", "مسدود شد"],
  ["فعال کردن", bob, "ACTIVE", "مسدود کردن", "فعال شد"],
])(
  "updates the status of %s and leaves the other rows intact",
  async (action, user, status, nextAction, message) => {
    await render(h(AdminUsers));
    await click(row(user.name).getByRole("button", { name: action }));
    expect(api.patch).toHaveBeenCalledWith("/admin/users/" + user.id, {
      status,
    });
    expect(
      row(user.name).getByRole("button", { name: nextAction }),
    ).toBeTruthy();
    const other = user === alice ? bob : alice;
    expect(
      row(other.name).getByRole("button", { name: nextAction }),
    ).toBeTruthy();
    const protectedRow = row("ناشناس");
    expect(protectedRow.getByText("محافظت‌شده")).toBeTruthy();
    expect(protectedRow.queryByRole("button")).toBeNull();
    expect(toast.success).toHaveBeenCalledWith(user.name + " " + message);
  },
);

test.each([
  [new ApiRequestError("Role denied", 403), "Role denied"],
  [new Error("Offline"), "Offline"],
  [null, "به‌روزرسانی کاربر ممکن نشد."],
])(
  "keeps the previous status after a failed update %# and permits retry",
  async (failure, message) => {
    api.patch.mockRejectedValueOnce(failure).mockResolvedValueOnce(null);
    await render(h(AdminUsers));
    await click(button("مسدود کردن"));
    expect(toast.error).toHaveBeenCalledWith(message);
    expect(toast.success).not.toHaveBeenCalled();
    expect(
      row(alice.name).getByRole("button", { name: "مسدود کردن" }),
    ).toBeTruthy();
    await click(button("مسدود کردن"));
    expect(api.patch).toHaveBeenCalledTimes(2);
    expect(
      row(alice.name).getByRole("button", { name: "فعال کردن" }),
    ).toBeTruthy();
  },
);

test.each([
  ["name", " STONE ", "PROVIDER", alice.name],
  ["email", " BOB@ ", "CUSTOMER", bob.name],
  ["role mismatch", "stone", "CUSTOMER", null],
  ["nothing matches", "no such account", "all", null],
])("combines role and %s search", async (_, search, role, expected) => {
  await render(h(AdminUsers));
  await change(screen.getByPlaceholderText("جستجوی نام یا ایمیل..."), search);
  await change(screen.getByRole("combobox"), role);
  expect(screen.getByText(expected ?? "کاربری یافت نشد")).toBeTruthy();
  expect(screen.getAllByRole("row")).toHaveLength(2);
  expect(api.get).toHaveBeenCalledTimes(1);
});

test.each([
  [
    "search",
    async () =>
      change(screen.getByPlaceholderText("جستجوی نام یا ایمیل..."), "Studio"),
  ],
  ["role", async () => change(screen.getByRole("combobox"), "CUSTOMER")],
])(
  "paginates forward and back, then resets after changing %s",
  async (_, setFilter) => {
    const users = Array.from({ length: 8 }, (_, index) => ({
      ...bob,
      id: "studio-" + index,
      name: "Studio " + index,
    }));
    api.get.mockResolvedValueOnce({ data: users });
    await render(h(AdminUsers));
    expect(button("قبلی").disabled).toBe(true);
    expect(screen.getByText("Studio 0")).toBeTruthy();
    await click(button("بعدی"));
    expect(screen.getByText("Studio 7")).toBeTruthy();
    expect(button("بعدی").disabled).toBe(true);
    await click(button("قبلی"));
    expect(screen.getByText("Studio 0")).toBeTruthy();
    await click(button("بعدی"));
    await setFilter();
    expect(screen.getByText("Studio 0")).toBeTruthy();
    expect(screen.queryByText("Studio 7")).toBeNull();
  },
);

test.each([
  [
    "rejected request",
    () => api.get.mockRejectedValueOnce(new Error("Offline")),
  ],
  ["missing response", () => api.get.mockResolvedValueOnce(null)],
  ["invalid data", () => api.get.mockResolvedValueOnce({ data: {} })],
])(
  "uses demo users after %s and refreshes with real users",
  async (_, fail) => {
    fail();
    await render(h(AdminUsers));
    expect(screen.getByText(platformUsers[0].name)).toBeTruthy();
    expect(screen.queryByText(alice.name)).toBeNull();
    await click(button("بارگذاری مجدد"));
    expect(screen.getByText(alice.name)).toBeTruthy();
    expect(screen.queryByText(platformUsers[0].name)).toBeNull();
    expect(api.get.mock.calls).toEqual([["/admin/users"], ["/admin/users"]]);
  },
);
