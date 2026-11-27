/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("next/navigation", () => ({ useRouter: jest.fn() }));
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
}));
jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));
jest.mock("@/components/ui/select", () =>
  require("../../../support/native-select.cjs"),
);

const { createElement: h } = require("react");
const { fireEvent, screen } = require("@testing-library/dom");
const { GearForm } = require("../../../../src/components/gear/gear-form");
const { act, render } = require("../../../support/render.cjs");
const { api, ApiRequestError } = require("@/lib/api");
const { useRouter } = require("next/navigation");
const { toast } = require("sonner");

const listing = {
  id: "gear-1",
  title: "Test Camera",
  brand: "Brand",
  categoryId: "camera",
  description: "A well maintained test camera",
  pricePerDay: 5000,
  stock: 2,
  images: ["https://example.test/camera.jpg"],
  specs: { Lens: "50 mm" },
};
const push = jest.fn();
const refresh = jest.fn();
const back = jest.fn();
const click = (name) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
const change = (field, value) => fireEvent.change(field, { target: { value } });

async function fillNew(stock) {
  await act(async () => {
    for (const [field, value] of [
      [screen.getByLabelText("عنوان"), listing.title],
      [screen.getByLabelText("برند"), listing.brand],
      [screen.getByLabelText("توضیحات"), listing.description],
      [screen.getByLabelText(/قیمت هر روز/), String(listing.pricePerDay)],
      [screen.getByLabelText(/موجودی \/ تعداد واحد/), String(stock)],
      [screen.getByRole("combobox"), listing.categoryId],
      [
        screen.getByPlaceholderText("https://example.com/image.jpg"),
        listing.images[0],
      ],
      [screen.getByPlaceholderText(/نام مشخصه/), " Lens "],
      [screen.getByPlaceholderText(/مقدار/), " 50 mm "],
    ])
      change(field, value);
  });
}

beforeEach(() => {
  jest.resetAllMocks();
  useRouter.mockReturnValue({ push, refresh, back });
  api.get.mockResolvedValue({
    data: [{ id: "camera", name: "Cameras", slug: "cameras" }],
  });
  api.post.mockResolvedValue({});
  api.put.mockResolvedValue({});
});

test.each([0, 4])(
  "adds a listing with stock %i and canonical payload types",
  async (stock) => {
    await render(h(GearForm));
    await fillNew(stock);
    await click("افزودن کالا");
    expect(api.post).toHaveBeenCalledWith("/provider/gear", {
      name: listing.title,
      brand: listing.brand,
      description: listing.description,
      categoryId: listing.categoryId,
      pricePerDay: listing.pricePerDay,
      stock,
      images: listing.images,
      specifications: listing.specs,
    });
    expect(push).toHaveBeenCalledWith("/dashboard/provider/gear");
    expect(refresh).toHaveBeenCalledTimes(1);
  },
);

test.each([
  [
    new ApiRequestError("Category access denied", 403),
    "Category access denied",
  ],
  [new TypeError("Offline"), "بارگذاری دسته‌بندی‌ها ممکن نشد."],
])(
  "shows the category loading failure and blocks a valid selection %#",
  async (failure, message) => {
    api.get.mockRejectedValue(failure);
    await render(h(GearForm));
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Cameras" })).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  },
);

test.each([
  [false, new Error("Offline"), "افزودن کالا ممکن نشد. دوباره تلاش کنید."],
  [true, new Error("Offline"), "به‌روزرسانی کالا ممکن نشد. دوباره تلاش کنید."],
  [true, new ApiRequestError("Listing changed", 409), "Listing changed"],
])(
  "shows a submission failure and stays on the form, editing=%s %#",
  async (editing, failure, message) => {
    const method = editing ? "put" : "post";
    api[method].mockRejectedValueOnce(failure);
    await render(h(GearForm, editing ? { initialGear: listing } : {}));
    if (!editing) await fillNew(2);
    const label = editing ? "ذخیره تغییرات" : "افزودن کالا";
    await click(label);
    expect(api[method]).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(message);
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: label }).disabled).toBe(false);
    await click(label);
    expect(push).toHaveBeenCalledWith("/dashboard/provider/gear");
  },
);

test("cancel returns to the previous route without writing", async () => {
  await render(h(GearForm, { initialGear: listing }));
  await click("انصراف");
  expect(back).toHaveBeenCalled();
  expect(api.put).not.toHaveBeenCalled();
});
