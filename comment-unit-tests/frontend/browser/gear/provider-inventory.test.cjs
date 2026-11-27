/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), delete: jest.fn() },
}));
jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const ProviderInventoryPage =
  require("../../../../src/app/dashboard/provider/gear/page").default;
const { act, render } = require("../../../support/render.cjs");
const { api, ApiRequestError } = require("@/lib/api");
const { availabilityLabel } = require("@/lib/labels");
const { gearItems } = require("@/lib/content");
const { formatNumber } = require("@/lib/format");
const { toast } = require("sonner");

const listing = {
  id: "gear-8",
  name: "Fixture Camera",
  slug: "fixture-camera",
  brand: "Test Brand",
  pricePerDay: 1000,
  stock: 5,
  availableStock: 2,
  images: ["/camera.jpg"],
  specifications: {},
};
const deleteButton = () =>
  within(screen.getByText(listing.name).closest("tr")).getByRole("button");
const confirmation = (name) =>
  within(screen.getByRole("dialog")).getByRole("button", { name });
const click = (target) =>
  act(async () => {
    fireEvent.click(target);
  });

beforeEach(() => {
  jest.resetAllMocks();
  api.get.mockResolvedValue({ data: [listing] });
  api.delete.mockResolvedValue(null);
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});

test.each([
  [listing, availabilityLabel.AVAILABLE, "Test Brand"],
  [
    { ...listing, brand: null, availableStock: 0, images: [] },
    availabilityLabel.RENTED,
    "برند نامشخص",
  ],
])(
  "renders provided or fallback stock, image and brand data %#",
  async (gear, availability, brand) => {
    api.get.mockResolvedValue({ data: [gear] });
    await render(h(ProviderInventoryPage));
    const row = within(screen.getByText(listing.name).closest("tr"));
    expect(row.getByText(brand)).toBeTruthy();
    expect(row.getByText(availability)).toBeTruthy();
    expect(row.getByRole("link").getAttribute("href")).toBe(
      "/dashboard/provider/gear/gear-8/edit",
    );
    if (gear.images.length)
      expect(row.getByRole("img").getAttribute("alt")).toBe(listing.name);
    else expect(row.getByText("بدون تصویر")).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith("/provider/gear?limit=100");
  },
);

test.each([{ data: [] }, { data: { unexpected: "shape" } }])(
  "offers to add a first listing for an empty inventory %#",
  async (payload) => {
    api.get.mockResolvedValue(payload);
    await render(h(ProviderInventoryPage));
    expect(screen.getByText("هنوز کالایی ثبت نشده است.")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "اولین کالای خود را اضافه کنید" })
        .getAttribute("href"),
    ).toBe("/dashboard/provider/gear/new");
  },
);

test.each([
  new ApiRequestError("Catalog offline", 503),
  new TypeError("Offline"),
])("shows demo inventory if listing fetch fails %#", async (failure) => {
  api.get.mockRejectedValue(failure);
  await render(h(ProviderInventoryPage));
  expect(screen.getByText(gearItems[0].title)).toBeTruthy();
});

test("keeps the item on cancellation and removes it after a successful confirmation", async () => {
  await render(h(ProviderInventoryPage));
  await click(deleteButton());
  await click(confirmation("انصراف"));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText(listing.name)).toBeTruthy();
  expect(api.delete).not.toHaveBeenCalled();
  await click(deleteButton());
  await click(confirmation("حذف"));
  expect(api.delete).toHaveBeenCalledWith("/provider/gear/" + listing.id);
  expect(screen.queryByText(listing.name)).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(toast.success).toHaveBeenCalled();
});

test.each([
  [
    new ApiRequestError("Item is still in use", 409),
    "خطای " + formatNumber(409) + ": Item is still in use",
  ],
  [new Error("Network unavailable"), "حذف کالا ممکن نشد."],
])(
  "keeps the item and confirmation available after a failed delete %#",
  async (failure, text) => {
    api.delete.mockRejectedValueOnce(failure);
    await render(h(ProviderInventoryPage));
    await click(deleteButton());
    await click(confirmation("حذف"));
    expect(toast.error).toHaveBeenCalledWith(text);
    expect(screen.getByText(listing.name)).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
    await click(confirmation("حذف"));
    expect(api.delete).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(listing.name)).toBeNull();
  },
);
