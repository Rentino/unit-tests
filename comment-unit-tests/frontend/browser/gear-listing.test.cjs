/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const { createElement: h } = require("react");
const { fireEvent, screen } = require("@testing-library/dom");
const { act, render } = require("../../support/render.cjs");

jest.mock("@/lib/api", () => ({ api: { get: jest.fn() } }));
jest.mock("@/components/navbar", () => ({ Navbar: () => null }));
jest.mock("@/components/footer", () => ({ Footer: () => null }));
jest.mock("@/components/gear/gear-card", () => ({
  GearCard: ({ gear }) =>
    h("article", { "aria-label": gear.title }, gear.title),
}));
jest.mock("@/components/ui/select", () =>
  require("../../support/native-select.cjs"),
);

const GearListingPage = require("../../../src/app/gear/page").default;
const { api } = require("../../../src/lib/api");
const { gearItems } = require("../../../src/lib/content");

const categories = [
  { id: "cameras", slug: "cameras", name: "Cameras" },
  { id: "bikes", slug: "bikes", name: "Bikes" },
];
const gear = Array.from({ length: 7 }, (_, index) => {
  const category = index % 2 === 0 ? categories[0] : categories[1];
  return {
    id: `gear-${index}`,
    name: `Listing ${index}`,
    description: index === 3 ? "Special edition" : "Test item",
    brand: index === 4 ? "Nikon" : "Unknown",
    category,
    categoryId: category.id,
    availableStock: 1,
    pricePerDay: (index + 1) * 1_000_000,
    avgRating: index === 1 ? 5 : 3,
  };
});

beforeEach(() => {
  api.get
    .mockReset()
    .mockImplementation(async (path) => ({
      data: path === "/categories" ? categories : gear,
    }));
});

function listingNames() {
  return screen.queryAllByRole("article").map((item) => item.textContent);
}

test("reads data envelopes, paginates six listings, and resets the page on search", async () => {
  await render(h(GearListingPage));
  expect(api.get.mock.calls.map(([path]) => path)).toEqual([
    "/gear?limit=100",
    "/categories",
  ]);
  expect(listingNames()).toEqual(gear.slice(0, 6).map(({ name }) => name));
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "بعدی" })),
  );
  expect(listingNames()).toEqual(["Listing 6"]);
  const search = screen.getByRole("textbox", { name: "جستجوی کالا" });
  await act(async () =>
    fireEvent.change(search, { target: { value: " nIkOn " } }),
  );
  expect(listingNames()).toEqual(["Listing 4"]);
  await act(async () =>
    fireEvent.change(search, { target: { value: "special" } }),
  );
  expect(listingNames()).toEqual(["Listing 3"]);
});

test("filters by category and Rial price, sorts results and clears empty filters", async () => {
  await render(h(GearListingPage));
  const [category, price, sort] = screen.getAllByRole("combobox");
  await act(async () =>
    fireEvent.change(category, { target: { value: "cameras" } }),
  );
  expect(listingNames()).toEqual([
    "Listing 0",
    "Listing 2",
    "Listing 4",
    "Listing 6",
  ]);
  await act(async () =>
    fireEvent.change(price, { target: { value: "0-3000000" } }),
  );
  expect(listingNames()).toEqual(["Listing 0", "Listing 2"]);
  await act(async () =>
    fireEvent.change(sort, { target: { value: "price-desc" } }),
  );
  expect(listingNames()).toEqual(["Listing 2", "Listing 0"]);
  await act(async () =>
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "missing" },
    }),
  );
  expect(listingNames()).toEqual([]);
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "حذف فیلترها" })),
  );
  expect(listingNames()).toEqual(gear.slice(0, 6).map(({ name }) => name));
  expect([category.value, price.value, sort.value]).toEqual([
    "all",
    "all",
    "recommended",
  ]);
});

test("renders bundled gear when the backend is unavailable", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  api.get.mockRejectedValue(new Error("Offline"));
  await render(h(GearListingPage));
  expect(listingNames()).toEqual(
    gearItems.slice(0, 6).map(({ title }) => title),
  );
});
