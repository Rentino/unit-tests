/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const { createElement: h, Suspense } = require("react");
const { fireEvent, screen } = require("@testing-library/dom");
const { act, render } = require("../../support/render.cjs");

jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), post: jest.fn() },
}));
jest.mock("sonner", () => ({ toast: { error: jest.fn() } }));

const PayPage =
  require("../../../src/app/dashboard/customer/orders/[id]/pay/page").default;
const { api } = require("../../../src/lib/api");
const { rentalOrders } = require("../../../src/lib/content");
const { toast } = require("sonner");

const order = {
  id: "order-1",
  startDate: "2026-10-08",
  endDate: "2026-10-10",
  totalAmount: 5_000_000,
  gearTitle: "Test Camera",
  status: "CONFIRMED",
};

function renderPayPage(id = order.id) {
  return render(
    h(
      Suspense,
      { fallback: "Loading" },
      h(PayPage, { params: Promise.resolve({ id }) }),
    ),
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
  window.location.hash = "";
});

test.each([
  ["direct array", [order]],
  ["envelope", { success: true, data: [order] }],
  ["nested envelope", { data: { data: [order] } }],
])("finds the requested rental in a %s", async (_, response) => {
  api.get.mockResolvedValue(response);
  await renderPayPage();
  expect(api.get).toHaveBeenCalledWith("/rentals");
  expect(screen.getByText("Test Camera")).toBeTruthy();
});

test("shows the matching local rental when the backend fails", async () => {
  api.get.mockRejectedValue(new Error("Offline"));
  const [demoOrder] = rentalOrders;
  await renderPayPage(demoOrder.id);
  expect(screen.getByText(demoOrder.gearTitle)).toBeTruthy();
});

async function selectAndPay() {
  const pay = screen.getByRole("button", { name: /^پرداخت\s+[۰-۹]/u });
  expect(pay.disabled).toBe(true);
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: /پرداخت با زرین‌پال/ })),
  );
  expect(pay.disabled).toBe(false);
  await act(async () => fireEvent.click(pay));
}

test.each([
  [
    "direct response",
    { payment: { id: "pay-1" }, redirectUrl: "#mock-checkout" },
  ],
  [
    "envelope",
    {
      success: true,
      data: { payment: { id: "pay-1" }, redirectUrl: "#mock-checkout" },
    },
  ],
])("follows the redirect URL supplied in the %s", async (_, response) => {
  api.get.mockResolvedValue([order]);
  api.post.mockResolvedValue(response);
  await renderPayPage();
  await selectAndPay();
  expect(api.post).toHaveBeenCalledWith("/payments/create", {
    rentalOrderId: order.id,
    method: "ZARINPAL",
  });
  expect(window.location.hash).toBe("#mock-checkout");
  expect(toast.error).not.toHaveBeenCalled();
});

test("reports a missing payment redirect URL", async () => {
  api.get.mockResolvedValue([order]);
  api.post.mockResolvedValue({
    success: true,
    data: { payment: { id: "pay-1" } },
  });
  await renderPayPage();
  await selectAndPay();
  expect(toast.error).toHaveBeenCalledWith(
    expect.stringContaining("آدرس بازگشت پرداخت"),
  );
  expect(window.location.hash).toBe("");
});
