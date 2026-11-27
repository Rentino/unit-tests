/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({ api: { get: jest.fn() } }));
jest.mock("@/components/ui/select", () =>
  require("../../../support/native-select.cjs"),
);

const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const AdminRentals = require("@/app/dashboard/admin/rentals/page").default;
const { api } = require("@/lib/api");
const { rentalOrders } = require("@/lib/content");
const { formatNumber } = require("@/lib/format");
const { paymentStatusLabel } = require("@/lib/labels");
const { act, render } = require("../../../support/render.cjs");

const paid = {
  id: "camera-001",
  status: "PAID",
  startDate: "2026-07-01",
  endDate: "2026-07-03",
  createdAt: "2026-06-20",
  totalAmount: "700000",
  customer: { name: "Nila Studio", email: "nila@example.org" },
  items: [
    { gearItem: { name: "Prime Lens" }, quantity: 2 },
    { gearItem: null, quantity: 1 },
  ],
  payment: { status: "COMPLETED" },
};
const empty = {
  ...paid,
  id: "empty-001",
  status: "PLACED",
  items: [],
  customer: null,
  payment: null,
};
const unknown = {
  ...paid,
  id: "unknown-001",
  status: "CANCELLED",
  items: [{ gearItem: { name: "Tripod" }, quantity: 1 }],
  payment: { status: "REVERSED" },
};
const path = "/admin/rentals?page=1&limit=12";
const click = (name) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
const row = (id) =>
  within(screen.getByText("#" + id.slice(0, 8)).closest("tr"));

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});

test.each([
  [
    "a paid order",
    paid,
    "Prime Lens × " + formatNumber(2) + ", کالای ناشناس",
    "Nila Studio",
    paymentStatusLabel.COMPLETED,
  ],
  ["an empty order", empty, "بدون کالا", "ناشناس", "پرداخت نشده"],
  ["an unknown payment status", unknown, "Tripod", "Nila Studio", "REVERSED"],
])(
  "renders gear, customer, and payment fields for %s",
  async (_, order, gear, customer, payment) => {
    api.get.mockResolvedValueOnce({ data: [order] });
    await render(h(AdminRentals));
    expect(api.get).toHaveBeenCalledWith(path);
    expect(row(order.id).getByText(gear)).toBeTruthy();
    expect(row(order.id).getByText(customer)).toBeTruthy();
    expect(row(order.id).getByText(payment)).toBeTruthy();
  },
);

test.each([
  ["PAID", paid],
  ["CANCELLED", unknown],
])(
  "passes %s to the API and resets the current page",
  async (status, order) => {
    api.get
      .mockResolvedValueOnce({
        data: [empty],
        meta: { page: 1, total: 13, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        data: [paid],
        meta: { page: 2, total: 13, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        data: [empty],
        meta: { page: 1, total: 13, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        data: [paid],
        meta: { page: 2, total: 13, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        data: [order],
        meta: { page: 1, total: 1, totalPages: 1 },
      });
    await render(h(AdminRentals));
    expect(screen.getByRole("button", { name: "قبلی" }).disabled).toBe(true);
    await click("بعدی");
    expect(screen.getByRole("button", { name: "بعدی" }).disabled).toBe(true);
    await click("قبلی");
    expect(api.get).toHaveBeenLastCalledWith(path);
    await click("بعدی");
    await act(async () => {
      fireEvent.change(screen.getByRole("combobox"), {
        target: { value: status },
      });
    });
    expect(api.get.mock.calls.map(([url]) => url)).toEqual([
      path,
      "/admin/rentals?page=2&limit=12",
      path,
      "/admin/rentals?page=2&limit=12",
      path + "&status=" + status,
    ]);
    expect(row(order.id).getByText("#" + order.id.slice(0, 8))).toBeTruthy();
    expect(screen.queryByRole("button", { name: "بعدی" })).toBeNull();
  },
);

test.each([
  [
    "rejected request",
    () => api.get.mockRejectedValueOnce(new Error("Offline")),
  ],
  ["missing response", () => api.get.mockResolvedValueOnce(null)],
  ["malformed data", () => api.get.mockResolvedValueOnce({ data: "invalid" })],
])(
  "renders demo orders after %s and replaces them on refresh",
  async (_, fail) => {
    fail();
    api.get.mockResolvedValueOnce({ data: [] });
    await render(h(AdminRentals));
    expect(screen.getByText(rentalOrders[0].gearTitle)).toBeTruthy();
    await click("بارگذاری مجدد");
    expect(
      screen.getByRole("heading", { name: "سفارش اجاره‌ای وجود ندارد" }),
    ).toBeTruthy();
    expect(screen.queryByText(rentalOrders[0].gearTitle)).toBeNull();
    expect(api.get.mock.calls).toEqual([[path], [path]]);
  },
);
