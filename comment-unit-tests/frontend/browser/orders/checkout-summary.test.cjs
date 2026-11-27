/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), post: jest.fn() },
}));
jest.mock("sonner", () => ({ toast: { error: jest.fn() } }));

const { Component, Suspense, createElement: h } = require("react");
const { fireEvent, screen } = require("@testing-library/dom");
const Checkout =
  require("@/app/dashboard/customer/orders/[id]/pay/page").default;
const { api } = require("@/lib/api");
const { rentalOrders } = require("@/lib/content");
const { toast } = require("sonner");
const { act, render } = require("../../../support/render.cjs");

class Boundary extends Component {
  state = { digest: null };
  static getDerivedStateFromError(error) {
    return { digest: error.digest ?? error.message };
  }
  render() {
    return this.state.digest
      ? h("p", null, this.state.digest)
      : this.props.children;
  }
}

const order = {
  id: "new-order",
  status: "CONFIRMED",
  startDate: "2026-07-01",
  endDate: "2026-07-04",
  totalAmount: "300000",
};
const mount = (id = order.id) =>
  render(
    h(
      Boundary,
      null,
      h(
        Suspense,
        { fallback: "Resolving route" },
        h(Checkout, { params: Promise.resolve({ id }) }),
      ),
    ),
  );
const pay = () => screen.getByRole("button", { name: /^پرداخت\s+[۰-۹]/u });
const choose = () => screen.getByRole("button", { name: /پرداخت با زرین‌پال/ });
const click = (button) =>
  act(async () => {
    fireEvent.click(button);
  });

beforeEach(() => {
  jest.resetAllMocks();
  window.location.hash = "";
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.spyOn(console, "log").mockImplementation(() => {});
});

test.each([
  [
    "one named item with an image",
    [{ gearItem: { name: "Zoom Lens", images: ["/lens.jpg"] } }],
    "Zoom Lens",
    "/lens.jpg",
  ],
  [
    "two named items",
    [{ gearItem: { name: "Zoom Lens" } }, { gearItem: { name: "Tripod" } }],
    "Zoom Lens + 1 مورد دیگر",
    null,
  ],
  ["no items", [], "کالای اجاره‌ای", null],
  ["an unnamed item", [{ gearItem: null }], "کالای اجاره‌ای", null],
])(
  "summarizes a rental with %s and requires a payment choice",
  async (_, items, title, image) => {
    api.get.mockResolvedValueOnce({ data: [{ ...order, items }] });
    await mount();
    expect(screen.getByText(title)).toBeTruthy();
    const picture = screen.queryByRole("img", { name: title });
    expect(picture?.getAttribute("src") ?? null).toBe(image);
    expect(pay().disabled).toBe(true);
    await click(pay());
    expect(api.post).not.toHaveBeenCalled();
    await click(choose());
    expect(pay().disabled).toBe(false);
  },
);

test.each([
  ["no matching ID", { data: [{ ...order, id: "different-order" }] }],
  ["malformed nested data", { data: { data: {} } }],
])(
  "uses the demo by ID and then reaches the Next not-found boundary for %s",
  async (_, response) => {
    api.get.mockResolvedValue(response);
    const demo = rentalOrders[0];
    await mount(demo.id);
    expect(screen.getByText(demo.gearTitle)).toBeTruthy();

    await mount();
    expect(screen.getByText("NEXT_HTTP_ERROR_FALLBACK;404")).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
  },
);

test.each([
  ["null payload", null],
  ["string payload", "unexpected response"],
  ["null nested data", { data: null }],
])(
  "keeps checkout available after receiving a %s instead of a redirect",
  async (_, response) => {
    api.get.mockResolvedValueOnce({ data: [order] });
    api.post
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce({ redirectUrl: "#retried" });
    await mount();
    await click(choose());
    await click(pay());
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining("آدرس بازگشت پرداخت"),
    );
    expect(window.location.hash).toBe("");
    expect(pay().disabled).toBe(false);
    await click(pay());
    expect(api.post).toHaveBeenCalledTimes(2);
    expect(window.location.hash).toBe("#retried");
  },
);
