/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), post: jest.fn() },
}));
jest.mock("sonner", () => ({ toast: { error: jest.fn() } }));

const { createElement: h, Suspense } = require("react");
const { fireEvent, screen } = require("@testing-library/dom");
const Checkout =
  require("../../../../src/app/dashboard/customer/orders/[id]/pay/page").default;
const { render, act } = require("../../../support/render.cjs");
const { api, ApiRequestError } = require("@/lib/api");
const { toast } = require("sonner");

const order = {
  id: "order-1",
  startDate: "2030-11-02",
  endDate: "2030-11-04",
  totalAmount: 2_500_000,
  gearTitle: "Film Camera",
  status: "CONFIRMED",
};
const button = () => screen.getByRole("button", { name: /^پرداخت\s+[۰-۹]/u });
const click = (target) =>
  act(async () => {
    fireEvent.click(target);
  });
const mount = (id = order.id) =>
  render(
    h(
      Suspense,
      { fallback: "Loading" },
      h(Checkout, { params: Promise.resolve({ id }) }),
    ),
  );

beforeEach(() => {
  jest.resetAllMocks();
  window.location.hash = "";
  api.get.mockResolvedValue({ data: [order] });
  api.post.mockResolvedValue({ data: { redirectUrl: "#checkout" } });
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});

test.each([
  [new ApiRequestError("Order changed", 409), "Order changed"],
  [new Error("Connection interrupted"), "Connection interrupted"],
  [null, "ایجاد نشست پرداخت ناموفق بود."],
])(
  "handles payment creation failure and resumes on a second click %#",
  async (failure, message) => {
    api.post.mockRejectedValueOnce(failure);
    await mount();
    await click(screen.getByRole("button", { name: /پرداخت با زرین‌پال/ }));
    await click(button());
    expect(toast.error).toHaveBeenCalledWith(message);
    expect(window.location.hash).toBe("");
    expect(button().disabled).toBe(false);
    await click(button());
    expect(api.post).toHaveBeenCalledTimes(2);
    expect(window.location.hash).toBe("#checkout");
  },
);

test.each([
  new ApiRequestError("Session expired", 401),
  new TypeError("Offline"),
])(
  "reports an unavailable non-demo rental when loading fails %#",
  async (failure) => {
    api.get.mockRejectedValue(failure);
    await mount("unknown-order");
    expect(screen.getByText("بارگذاری این سفارش اجاره ممکن نیست")).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
  },
);
