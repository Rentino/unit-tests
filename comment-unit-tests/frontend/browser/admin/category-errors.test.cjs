/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));
jest.mock("sonner", () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));
const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const AdminCategoriesPage =
  require("../../../../src/app/dashboard/admin/categories/page").default;
const { render, act } = require("../../../support/render.cjs");
const { api, ApiRequestError } = require("@/lib/api");
const { toast } = require("sonner");

const category = { id: "camera", slug: "cameras", name: "Cameras" };
const input = () =>
  within(screen.getByRole("dialog")).getByLabelText("نام دسته‌بندی");
const button = (name) => screen.getByRole("button", { name });
const click = (target) =>
  act(async () => {
    fireEvent.click(target);
  });
const submit = (name) =>
  act(async () => {
    fireEvent.change(input(), { target: { value: name } });
    fireEvent.submit(input().form);
  });

beforeEach(() => {
  jest.resetAllMocks();
  api.get.mockResolvedValue({ data: [category] });
  api.delete.mockResolvedValue(null);
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});

test.each([
  [
    "post",
    "افزودن دسته‌بندی",
    new ApiRequestError("Name already used", 409),
    "Name already used",
  ],
  ["put", "ویرایش دسته‌بندی", new Error("Offline"), "Offline"],
  ["post", "افزودن دسته‌بندی", null, "افزودن دسته‌بندی ممکن نشد."],
  ["put", "ویرایش دسته‌بندی", null, "به‌روزرسانی دسته‌بندی ممکن نشد."],
])(
  "keeps an editable dialog open when %s fails %#",
  async (method, label, failure, expected) => {
    api[method].mockRejectedValueOnce(failure);
    await render(h(AdminCategoriesPage));
    await click(button(label));
    await submit("  Film cameras  ");
    expect(api[method]).toHaveBeenCalledWith(
      method === "post" ? "/categories" : "/categories/camera",
      { name: "Film cameras" },
    );
    expect(input().value).toBe("  Film cameras  ");
    expect(toast.error).toHaveBeenCalledWith(expected);
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.queryByText("Film cameras")).toBeNull();
  },
);

test("rejects a name that only contains spaces", async () => {
  await render(h(AdminCategoriesPage));
  await click(button("افزودن دسته‌بندی"));
  await submit("   ");
  expect(toast.error).toHaveBeenCalledWith("نام دسته‌بندی الزامی است.");
  expect(api.post).not.toHaveBeenCalled();
});

test.each([
  [
    new ApiRequestError("Items reference this category", 409),
    "Items reference this category",
  ],
  [new Error("Offline"), "Offline"],
  [null, "حذف دسته‌بندی ممکن نشد."],
])(
  "preserves the category on delete failure and permits retry %#",
  async (failure, expected) => {
    jest.spyOn(window, "confirm").mockReturnValue(true);
    api.delete.mockRejectedValueOnce(failure);
    await render(h(AdminCategoriesPage));
    await click(button("حذف دسته‌بندی"));
    expect(toast.error).toHaveBeenCalledWith(expected);
    expect(screen.getByText("Cameras")).toBeTruthy();
    expect(button("حذف دسته‌بندی").disabled).toBe(false);
    await click(button("حذف دسته‌بندی"));
    expect(api.delete).toHaveBeenNthCalledWith(2, "/categories/camera");
    expect(screen.queryByText("Cameras")).toBeNull();
  },
);
