/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const { createElement: h } = require("react");
const { screen } = require("@testing-library/dom");
const { render } = require("../../support/render.cjs");

jest.mock("@/lib/api", () => ({ api: { get: jest.fn(), patch: jest.fn() } }));

const ProviderOrdersPage =
  require("../../../src/app/dashboard/provider/orders/page").default;
const CustomerPaymentsPage =
  require("../../../src/app/dashboard/customer/payments/page").default;
const { api } = require("../../../src/lib/api");
const { paymentHistory } = require("../../../src/lib/content");

const order = {
  id: "o-1",
  startDate: "2026-10-08",
  endDate: "2026-10-10",
  totalAmount: 5_000_000,
  status: "PLACED",
  customerName: "Test Customer",
  items: [
    { gearItem: { name: "Canon Camera" } },
    { gear: { title: "Tripod" } },
  ],
};
const payment = {
  id: "p-1",
  rentalOrderId: order.id,
  transactionId: "TEST-TXN-001",
  amount: 5_000_000,
  method: "SIMULATED",
  status: "COMPLETED",
  paidAt: "2026-10-08T09:00:00Z",
};

beforeEach(() => {
  api.get.mockReset();
  jest.spyOn(console, "log").mockImplementation(() => {});
});

test.each([
  ["direct array", [order]],
  ["envelope", { success: true, data: [order] }],
  ["nested orders", { success: true, data: { orders: [order] } }],
  ["nested rentals", { success: true, data: { rentals: [order] } }],
  ["top-level orders", { orders: [order] }],
  ["top-level rentals", { rentals: [order] }],
])("renders provider orders from a %s response", async (_, data) => {
  api.get.mockResolvedValue(data);
  await render(h(ProviderOrdersPage));
  expect(screen.getByText("Canon Camera, Tripod")).toBeTruthy();
  expect(screen.getByText(order.customerName)).toBeTruthy();
  expect(api.get.mock.calls[0][0]).toBe("/provider/orders");
});

test("prefers the explicit gear title in a provider order", async () => {
  api.get.mockResolvedValue([{ ...order, gearTitle: "Camera package" }]);
  await render(h(ProviderOrdersPage));
  expect(screen.getByText("Camera package")).toBeTruthy();
  expect(screen.queryByText("Canon Camera, Tripod")).toBeNull();
});

test.each([
  ["direct array", [payment]],
  ["envelope", { success: true, data: [payment], meta: { total: 1 } }],
  [
    "nested envelope",
    { success: true, data: { data: [payment], meta: { total: 1 } } },
  ],
])("renders customer payments from a %s response", async (_, data) => {
  api.get.mockResolvedValue(data);
  await render(h(CustomerPaymentsPage));
  expect(screen.getByText(payment.transactionId)).toBeTruthy();
  expect(screen.getByText("۵۰۰٬۰۰۰ تومان")).toBeTruthy();
  expect(api.get).toHaveBeenCalledWith("/payments");
});

test("renders bundled payment fixtures when the payment API is unavailable", async () => {
  api.get.mockRejectedValue(new Error("Offline"));
  await render(h(CustomerPaymentsPage));
  expect(screen.getByText(paymentHistory[0].transactionId)).toBeTruthy();
});
