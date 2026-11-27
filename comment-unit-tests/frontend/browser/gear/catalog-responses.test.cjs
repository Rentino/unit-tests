/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({ api: { get: jest.fn() } }));
jest.mock("@/components/navbar", () => ({ Navbar: () => null }));
jest.mock("@/components/footer", () => ({ Footer: () => null }));
jest.mock("@/components/ui/select", () =>
  require("../../../support/native-select.cjs"),
);
jest.mock("@/components/gear/gear-card", () => ({
  GearCard: ({ gear }) =>
    require("react").createElement("article", null, gear.title),
}));

const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const GearCatalog = require("@/app/gear/page").default;
const { api } = require("@/lib/api");
const { gearItems } = require("@/lib/content");
const { act, render } = require("../../../support/render.cjs");

const listings = Array.from({ length: 9 }, (_, index) => ({
  id: "camera-" + index,
  name: "Camera " + index,
  slug: "camera-" + index,
  availableStock: 1,
  pricePerDay: 1000000 * (9 - index),
  avgRating: index === 8 ? 5 : index === 0 ? 4 : 3,
}));
const category = { name: "Lenses", slug: "lenses", id: "lenses" };
const labels = () =>
  screen.queryAllByRole("article").map((item) => item.textContent);
const button = (name) => screen.getByRole("button", { name });

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  api.get.mockImplementation(async (url) => ({
    data: url === "/categories" ? [category] : listings,
  }));
});

test.each([
  ["no response", null],
  ["missing array", {}],
  ["invalid array", { data: false }],
])("uses demo gear and categories after %s", async (_, response) => {
  api.get.mockResolvedValueOnce(response);
  await render(h(GearCatalog));
  expect(labels()).toEqual(gearItems.slice(0, 6).map(({ title }) => title));
  expect(
    within(screen.getAllByRole("combobox")[0]).queryByRole("option", {
      name: category.name,
    }),
  ).toBeNull();
  expect(api.get.mock.calls).toEqual([
    ["/gear?limit=100", { auth: false }],
    ["/categories", { auth: false }],
  ]);
});

test.each([
  ["null", null],
  ["invalid", { data: false }],
])("retains live listings after a %s category result", async (_, response) => {
  api.get
    .mockResolvedValueOnce({ data: listings })
    .mockResolvedValueOnce(response);
  await render(h(GearCatalog));
  expect(labels()).toEqual(listings.slice(0, 6).map(({ name }) => name));
  const categories = within(screen.getAllByRole("combobox")[0]);
  expect(
    categories.getByRole("option", { name: "همه دسته‌بندی‌ها" }),
  ).toBeTruthy();
  expect(categories.queryByRole("option", { name: category.name })).toBeNull();
});

test.each([
  [
    "price-asc",
    ["Camera 8", "Camera 7", "Camera 6", "Camera 5", "Camera 4", "Camera 3"],
  ],
  [
    "rating",
    ["Camera 8", "Camera 0", "Camera 1", "Camera 2", "Camera 3", "Camera 4"],
  ],
])(
  "resets to the first page and orders listings by %s",
  async (sort, expected) => {
    await render(h(GearCatalog));
    expect(button("قبلی").disabled).toBe(true);
    await act(async () => {
      fireEvent.click(button("بعدی"));
    });
    expect(labels()).toEqual(["Camera 6", "Camera 7", "Camera 8"]);
    expect(button("بعدی").disabled).toBe(true);
    await act(async () => {
      fireEvent.click(button("قبلی"));
    });
    expect(labels()[0]).toBe("Camera 0");
    await act(async () => {
      fireEvent.click(button("بعدی"));
    });
    await act(async () => {
      fireEvent.change(screen.getAllByRole("combobox")[2], {
        target: { value: sort },
      });
    });
    expect(labels()).toEqual(expected);
    expect(button("قبلی").disabled).toBe(true);
  },
);
