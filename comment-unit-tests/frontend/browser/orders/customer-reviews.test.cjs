/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), post: jest.fn() },
}));
jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const CustomerOrdersPage =
  require("../../../../src/app/dashboard/customer/orders/page").default;
const { act, render } = require("../../../support/render.cjs");
const { api, ApiRequestError } = require("@/lib/api");
const { toast } = require("sonner");

const item = (gearItemId, name) => ({
  gearItemId,
  gearItem: { name, images: [] },
  quantity: 1,
  pricePerDay: 500,
  subtotal: 1000,
});
const fixture = {
  id: "order-7",
  status: "RETURNED",
  startDate: "2030-10-10",
  endDate: "2030-10-12",
  totalAmount: 2_000,
  items: [item("camera", "Camera"), item("tripod", "Tripod")],
};
const review = () => screen.getByRole("button", { name: "ثبت نظر" });
const modal = () => within(screen.getByRole("dialog"));
const click = (button) =>
  act(async () => {
    fireEvent.click(button);
  });

async function mount(options = {}) {
  api.get.mockResolvedValue({ data: [{ ...fixture, ...options }] });
  await render(h(CustomerOrdersPage));
}
async function open() {
  await click(review());
  return modal();
}
async function comment(dialog, value) {
  await act(async () => {
    fireEvent.change(dialog.getByRole("textbox"), { target: { value } });
  });
}

beforeEach(() => {
  jest.resetAllMocks();
  api.post.mockResolvedValue({});
});

test.each(["PLACED", "PAID", "CANCELLED"])(
  "does not let a %s order be reviewed or paid again",
  async (status) => {
    await mount({ status });
    expect(screen.queryByRole("button", { name: "ثبت نظر" })).toBeNull();
    expect(screen.queryByRole("link", { name: "پرداخت کن" })).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  },
);

test("shows the payment route for a confirmed rental", async () => {
  await mount({ status: "CONFIRMED" });
  expect(
    screen.getByRole("link", { name: "پرداخت کن" }).getAttribute("href"),
  ).toBe("/dashboard/customer/orders/order-7/pay");
  expect(screen.queryByRole("button", { name: "ثبت نظر" })).toBeNull();
});

test.each(["abcd", "  ab  "])(
  "disables review submission with a short or padded comment %#",
  async (text) => {
    await mount();
    const dialog = await open();
    await comment(dialog, text);
    expect(dialog.getByRole("button", { name: "ثبت نظر" }).disabled).toBe(true);
    expect(api.post).not.toHaveBeenCalled();
  },
);

test("posts one review per item with the chosen rating and trimmed comment", async () => {
  await mount();
  let dialog = await open();
  expect(dialog.getByRole("combobox").value).toBe("camera");
  await act(async () => {
    fireEvent.change(dialog.getByRole("combobox"), {
      target: { value: "tripod" },
    });
  });
  await click(dialog.getByRole("button", { name: "۳ ستاره" }));
  await comment(dialog, "  Worked very well  ");
  await click(dialog.getByRole("button", { name: "ثبت نظر" }));
  expect(api.post).toHaveBeenNthCalledWith(1, "/reviews", {
    rentalOrderId: fixture.id,
    gearItemId: "tripod",
    rating: 3,
    comment: "Worked very well",
  });
  expect(screen.queryByRole("dialog")).toBeNull();

  dialog = await open();
  expect(dialog.getByRole("combobox").value).toBe("camera");
  expect(dialog.queryByRole("option", { name: "Tripod" })).toBeNull();
  expect(dialog.getByRole("textbox").value).toBe("");
  await comment(dialog, "Good camera");
  await click(dialog.getByRole("button", { name: "ثبت نظر" }));
  expect(api.post).toHaveBeenNthCalledWith(2, "/reviews", {
    rentalOrderId: fixture.id,
    gearItemId: "camera",
    rating: 5,
    comment: "Good camera",
  });
  expect(screen.getByRole("button", { name: "نظر ثبت شد" }).disabled).toBe(
    true,
  );
});

test.each([
  [
    new ApiRequestError("Review already submitted", 409),
    "Review already submitted",
  ],
  [new TypeError("Offline"), "ثبت نظر ممکن نشد."],
])(
  "keeps a failed review in the dialog and permits retry %#",
  async (failure, feedback) => {
    api.post.mockRejectedValueOnce(failure);
    await mount({ items: [fixture.items[0]] });
    const dialog = await open();
    await comment(dialog, "A review to preserve");
    const submit = dialog.getByRole("button", { name: "ثبت نظر" });
    await click(submit);
    expect(toast.error).toHaveBeenCalledWith(feedback);
    expect(dialog.getByRole("textbox").value).toBe("A review to preserve");
    expect(submit.disabled).toBe(false);
    await click(submit);
    expect(api.post).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  },
);
