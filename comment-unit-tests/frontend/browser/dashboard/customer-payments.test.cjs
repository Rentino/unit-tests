/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({ api: { get: jest.fn() } }));

const { createElement: h } = require("react");
const { screen, within } = require("@testing-library/dom");
const CustomerPayments =
  require("@/app/dashboard/customer/payments/page").default;
const { api } = require("@/lib/api");
const { paymentHistory } = require("@/lib/content");
const { formatJalali, formatNumber, formatToman } = require("@/lib/format");
const { paymentStatusLabel } = require("@/lib/labels");
const { act, render } = require("../../../support/render.cjs");

const payment = {
  id: "pay-1",
  transactionId: "TX-100",
  method: "ZARINPAL",
  amount: "850000",
  status: "COMPLETED",
  paidAt: "2026-07-08",
  createdAt: "2026-07-07",
};
const stat = (label) =>
  screen.getByText(label, { selector: "p" }).nextElementSibling.textContent;
const row = (transaction) =>
  within(screen.getByText(transaction).closest("tr"));

beforeEach(() => jest.resetAllMocks());

test.each([
  ["wrapped array with metadata", { data: [payment], meta: { total: 30 } }, 30],
  ["wrapped array without metadata", { data: [payment] }, 1],
  [
    "nested response with metadata",
    { data: { data: [payment], meta: { total: 12 } } },
    12,
  ],
  ["nested response without metadata", { data: { data: [payment] } }, 1],
  ["direct array", [payment], 1],
])("loads a %s and reports its total", async (_, response, total) => {
  api.get.mockResolvedValueOnce(response);
  await render(h(CustomerPayments));
  expect(api.get).toHaveBeenCalledWith("/payments");
  expect(stat("کل پرداخت‌ها")).toBe(formatNumber(total));
  expect(stat("پرداخت موفق")).toBe(formatNumber(1));
  const current = row(payment.transactionId);
  expect(current.getByText("کالای اجاره‌ای")).toBeTruthy();
  expect(current.getByText("زرین‌پال")).toBeTruthy();
  expect(current.getAllByRole("cell")[3].textContent).toBe(formatToman(850000));
  expect(current.getByText(paymentStatusLabel.COMPLETED)).toBeTruthy();
  expect(current.getByText(formatJalali(payment.paidAt))).toBeTruthy();
  expect(current.queryByText(formatJalali(payment.createdAt))).toBeNull();
});

test.each([
  ["paid", "STRIPE", "زرین‌پال", paymentStatusLabel.COMPLETED],
  ["success", "SSLCOMMERZ", "زرین‌پال", paymentStatusLabel.COMPLETED],
  ["pending", "CASH", "CASH", paymentStatusLabel.PENDING],
  ["failed", "CARD", "CARD", paymentStatusLabel.FAILED],
  ["VOID", "BANK", "BANK", "VOID"],
  ["", "CARD", "CARD", "—"],
])(
  "renders status '%s' with method %s and the linked item",
  async (status, method, methodLabel, statusLabel) => {
    api.get.mockResolvedValueOnce({
      data: [
        {
          ...payment,
          status,
          method,
          paidAt: null,
          rentalOrder: {
            items: [
              {
                gearItem: {
                  name: "Zoom Lens",
                  brand: "Optical Studio",
                  images: ["/lens.jpg"],
                },
              },
            ],
          },
        },
      ],
    });
    await render(h(CustomerPayments));
    const current = row(payment.transactionId);
    expect(current.getByRole("img", { name: "Zoom Lens" })).toBeTruthy();
    expect(current.getByText("Optical Studio")).toBeTruthy();
    expect(current.getByText(methodLabel)).toBeTruthy();
    expect(current.getByText(statusLabel)).toBeTruthy();
    expect(current.getByText(formatJalali(payment.createdAt))).toBeTruthy();
    expect(stat("پرداخت موفق")).toBe(formatNumber(0));
  },
);

test.each([
  ["empty array", []],
  ["empty response", null],
  ["invalid nested array", { data: { data: {} } }],
  ["malformed outer data", { data: false }],
])("shows demo payments for %s", async (_, response) => {
  api.get.mockResolvedValueOnce(response);
  await render(h(CustomerPayments));
  expect(screen.getByText(paymentHistory[0].transactionId)).toBeTruthy();
  expect(stat("کل پرداخت‌ها")).toBe(formatNumber(paymentHistory.length));
});

test.each([new Error("Offline"), null])(
  "replaces the loading state with demo payments when the request rejects %#",
  async (error) => {
    let reject;
    api.get.mockReturnValueOnce(
      new Promise((_, fail) => {
        reject = fail;
      }),
    );
    await render(h(CustomerPayments));
    expect(stat("کل پرداخت‌ها")).toBe("—");
    expect(screen.queryByText(paymentHistory[0].transactionId)).toBeNull();
    await act(async () => {
      reject(error);
    });
    expect(screen.getByText(paymentHistory[0].transactionId)).toBeTruthy();
    expect(stat("کل پرداخت‌ها")).toBe(formatNumber(paymentHistory.length));
  },
);
