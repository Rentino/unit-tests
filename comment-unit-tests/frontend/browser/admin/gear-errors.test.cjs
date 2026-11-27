/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), patch: jest.fn() },
}));
const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const AdminGearPage =
  require("../../../../src/app/dashboard/admin/gear/page").default;
const { render, act } = require("../../../support/render.cjs");
const { api, ApiRequestError } = require("@/lib/api");

const listing = {
  id: "camera",
  name: "Fixture Camera",
  pricePerDay: 1000,
  stock: 2,
  availableStock: 1,
  isActive: true,
  images: ["/camera.jpg"],
};
const other = { ...listing, id: "tripod", name: "Tripod", images: [] };
const reload = () => click(screen.getByRole("button", { name: "تلاش دوباره" }));
const click = (target) =>
  act(async () => {
    fireEvent.click(target);
  });
const row = ({ name }) => within(screen.getByText(name).closest("tr"));

beforeEach(() => {
  jest.resetAllMocks();
  api.get.mockResolvedValue({ data: [listing, other] });
  api.patch.mockResolvedValue({});
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});

test.each([
  [new ApiRequestError("Catalog denied", 403), "Catalog denied"],
  [new Error("Connection closed"), "Connection closed"],
  [null, "بارگذاری فهرست کالاها ممکن نشد."],
])(
  "shows a load error and restores the list on retry %#",
  async (failure, message) => {
    api.get.mockRejectedValueOnce(failure);
    await render(h(AdminGearPage));
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByText(listing.name)).toBeNull();
    await reload();
    expect(screen.queryByText(message)).toBeNull();
    expect(screen.getByText(listing.name)).toBeTruthy();
    expect(api.get).toHaveBeenCalledTimes(2);
  },
);

test.each([
  [new ApiRequestError("Listing changed", 409), "Listing changed"],
  [new Error("Connection closed"), "Connection closed"],
  [null, "به‌روزرسانی وضعیت کالا ممکن نشد."],
])(
  "reports a rejected visibility update and restores the row after reload %#",
  async (failure, message) => {
    api.patch.mockRejectedValueOnce(failure);
    await render(h(AdminGearPage));
    await click(row(listing).getByRole("button", { name: "پنهان" }));
    expect(api.patch).toHaveBeenCalledWith("/admin/gear/camera", {
      isActive: false,
    });
    expect(screen.getByText(message)).toBeTruthy();
    await reload();
    expect(row(listing).getByText("قابل نمایش")).toBeTruthy();
  },
);

test.each([
  [false, "نمایش", true],
  [true, "پنهان", false],
])(
  "changes only the targeted row from isActive=%s",
  async (isActive, label, updated) => {
    api.get.mockResolvedValue({ data: [{ ...listing, isActive }, other] });
    await render(h(AdminGearPage));
    await click(row(listing).getByRole("button", { name: label }));
    expect(api.patch).toHaveBeenCalledWith("/admin/gear/camera", {
      isActive: updated,
    });
    expect(
      row(listing).getByRole("button", { name: updated ? "پنهان" : "نمایش" }),
    ).toBeTruthy();
    expect(row(other).getByRole("button", { name: "پنهان" })).toBeTruthy();
  },
);

test.each([{ data: [] }, {}])(
  "shows the empty-list state without pagination metadata %#",
  async (body) => {
    api.get.mockResolvedValue(body);
    await render(h(AdminGearPage));
    expect(screen.getByText("هنوز کالایی ثبت نشده است.")).toBeTruthy();
    expect(api.patch).not.toHaveBeenCalled();
  },
);
