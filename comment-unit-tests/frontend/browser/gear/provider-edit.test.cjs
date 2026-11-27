/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({ api: { get: jest.fn() } }));
jest.mock("next/navigation", () => ({ useParams: jest.fn() }));
jest.mock("@/components/gear/gear-form", () => {
  const { createElement: h } = require("react");
  return {
    GearForm: ({ initialGear }) => h("output", null, initialGear.title),
  };
});

const { createElement: h } = require("react");
const { screen } = require("@testing-library/dom");
const EditGearPage =
  require("../../../../src/app/dashboard/provider/gear/[id]/edit/page").default;
const { render } = require("../../../support/render.cjs");
const { api } = require("@/lib/api");
const { gearItems } = require("@/lib/content");
const { useParams } = require("next/navigation");

const demo = gearItems[0];

beforeEach(() => jest.resetAllMocks());

test.each([
  ["live only", "gear-live", "API Camera"],
  ["same as a demo listing", demo.id, "Updated Live Camera"],
])("edits API gear %s when its ID matches", async (_, id, name) => {
  useParams.mockReturnValue({ id });
  api.get.mockResolvedValue({
    data: [
      { id: "other", name: "Other" },
      { id, name },
    ],
  });
  await render(h(EditGearPage));
  expect(api.get).toHaveBeenCalledWith("/provider/gear");
  expect(screen.getByRole("status").textContent).toBe(name);
});

test.each(["empty", "malformed", "offline"])(
  "uses bundled gear when the API result is %s",
  async (scenario) => {
    useParams.mockReturnValue({ id: demo.id });
    if (scenario === "offline") api.get.mockRejectedValue(new Error("Offline"));
    else api.get.mockResolvedValue({ data: scenario === "empty" ? [] : {} });
    await render(h(EditGearPage));
    expect(screen.getByRole("status").textContent).toBe(demo.title);
  },
);

test.each(["empty", "offline"])(
  "reports an unknown ID when the API is %s",
  async (scenario) => {
    useParams.mockReturnValue({ id: "unknown" });
    if (scenario === "offline") api.get.mockRejectedValue(new Error("Offline"));
    else api.get.mockResolvedValue({ data: [] });
    await render(h(EditGearPage));
    expect(screen.getByText("کالا یافت نشد.")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  },
);

test("does not look up gear until the route includes an ID", async () => {
  useParams.mockReturnValue({});
  await render(h(EditGearPage));
  expect(api.get).not.toHaveBeenCalled();
  expect(screen.queryByRole("status")).toBeNull();
});
