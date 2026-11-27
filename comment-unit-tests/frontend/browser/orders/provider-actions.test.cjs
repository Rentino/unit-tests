/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), patch: jest.fn() },
}));
jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const ProviderOrdersPage =
  require("../../../../src/app/dashboard/provider/orders/page").default;
const { act, render } = require("../../../support/render.cjs");
const { api, ApiRequestError } = require("@/lib/api");
const { rentalStatusLabel } = require("@/lib/labels");
const { rentalOrders } = require("@/lib/content");
const { toast } = require("sonner");

const order = {
  id: "order-1",
  gearTitle: "Test Camera",
  customerName: "Test Customer",
  totalAmount: 25_000,
  status: "PLACED",
  startDate: "2030-10-10",
  endDate: "2030-10-12",
};
const other = {
  ...order,
  id: "order-2",
  gearTitle: "Other rental",
  status: "RETURNED",
};

async function mount(status = order.status) {
  api.get.mockResolvedValue({ data: [{ ...order, status }, other] });
  await render(h(ProviderOrdersPage));
  return within(screen.getByText(order.gearTitle).closest("tr"));
}

beforeEach(() => {
  jest.resetAllMocks();
  api.patch.mockResolvedValue({});
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});

test.each([
  ["PLACED", "تأیید", "CONFIRMED"],
  ["PAID", "ثبت تحویل", "PICKED_UP"],
  ["PICKED_UP", "ثبت بازگشت", "RETURNED"],
])("advances a %s order via the %s action", async (status, label, target) => {
  const row = await mount(status);
  await act(async () => {
    fireEvent.click(row.getByRole("button", { name: label }));
  });
  expect(api.patch).toHaveBeenCalledWith("/provider/orders/" + order.id, {
    status: target,
  });
  expect(row.getByText(rentalStatusLabel[target])).toBeTruthy();
  const otherRow = within(screen.getByText(other.gearTitle).closest("tr"));
  expect(otherRow.getByText(rentalStatusLabel.RETURNED)).toBeTruthy();
  expect(toast.success).toHaveBeenCalled();
});

test.each([
  [new ApiRequestError("The order has changed", 409), "The order has changed"],
  [new TypeError("Offline"), "به‌روزرسانی سفارش ممکن نشد."],
])(
  "keeps placed status and supports retry when advancement fails %#",
  async (failure, message) => {
    api.patch.mockRejectedValueOnce(failure);
    const row = await mount();
    const action = () => row.getByRole("button", { name: "تأیید" });
    await act(async () => {
      fireEvent.click(action());
    });
    expect(row.getByText(rentalStatusLabel.PLACED)).toBeTruthy();
    expect(toast.error).toHaveBeenCalledWith(message);
    expect(toast.success).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(action());
    });
    expect(row.getByText(rentalStatusLabel.CONFIRMED)).toBeTruthy();
  },
);

test.each([
  ["empty", []],
  ["unsupported", { data: { unrelated: [] } }],
])("shows an empty state for an %s list", async (_, data) => {
  api.get.mockResolvedValue(data);
  await render(h(ProviderOrdersPage));
  expect(screen.getByText("هنوز سفارشی ثبت نشده است.")).toBeTruthy();
});

test.each([
  new ApiRequestError("Order list failed", 503),
  new Error("Offline"),
])("shows demo orders when the list request fails %#", async (failure) => {
  api.get.mockRejectedValue(failure);
  await render(h(ProviderOrdersPage));
  expect(screen.getByText(rentalOrders[0].gearTitle)).toBeTruthy();
});
