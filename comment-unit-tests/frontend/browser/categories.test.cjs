/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const { act, render } = require("../../support/render.cjs");

jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));
jest.mock("sonner", () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

const AdminCategoriesPage =
  require("../../../src/app/dashboard/admin/categories/page").default;
const { api } = require("../../../src/lib/api");
const { categories } = require("../../../src/lib/content");
const category = { id: "cat-1", slug: "camera", name: "Cameras" };
const envelope = (data) => ({ success: true, message: "OK", data });

beforeEach(() => {
  jest.resetAllMocks();
  api.get.mockResolvedValue(envelope([category]));
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});

async function submitCategory(name) {
  const dialog = within(screen.getByRole("dialog"));
  await act(async () => {
    fireEvent.change(dialog.getByLabelText("نام دسته‌بندی"), {
      target: { value: name },
    });
    fireEvent.submit(dialog.getByLabelText("نام دسته‌بندی").form);
  });
}

test.each([
  ["array", [category]],
  ["envelope", envelope([category])],
])("reads the category list from a %s response", async (_, response) => {
  api.get.mockResolvedValue(response);
  await render(h(AdminCategoriesPage));
  expect(screen.getByText(category.name)).toBeTruthy();
});

test("uses the demo categories when the API is offline", async () => {
  api.get.mockRejectedValue(new Error("Offline"));
  await render(h(AdminCategoriesPage));
  expect(screen.getByText(categories[0].name)).toBeTruthy();
});

test.each([
  [
    "server response",
    envelope({ ...category, name: "Server Canonical Name" }),
    "Server Canonical Name",
  ],
  ["empty response", {}, "New Name"],
])("edits a category using the %s", async (_, response, displayedName) => {
  api.put.mockResolvedValue(response);
  await render(h(AdminCategoriesPage));
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "ویرایش دسته‌بندی" })),
  );
  expect(screen.getByLabelText("نام دسته‌بندی").value).toBe(category.name);
  await submitCategory("  New Name  ");
  expect(api.put).toHaveBeenCalledWith("/categories/cat-1", {
    name: "New Name",
  });
  expect(screen.getByText(displayedName)).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
});

test.each([
  [
    "returned category",
    envelope({ id: "cat-2", slug: "bikes", name: "Bikes" }),
    1,
  ],
  ["unexpected response", { success: true }, 2],
])("creates a category and handles a %s", async (_, response, fetchCount) => {
  const created = { id: "cat-2", slug: "bikes", name: "Bikes" };
  api.post.mockResolvedValue(response);
  api.get
    .mockResolvedValueOnce(envelope([category]))
    .mockResolvedValueOnce(envelope([category, created]));
  await render(h(AdminCategoriesPage));
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "افزودن دسته‌بندی" })),
  );
  expect(screen.getByLabelText("نام دسته‌بندی").value).toBe("");
  await submitCategory("Bikes");
  expect(api.post).toHaveBeenCalledWith("/categories", { name: "Bikes" });
  expect(screen.getByText("Bikes")).toBeTruthy();
  expect(api.get).toHaveBeenCalledTimes(fetchCount);
});

test("removes the category after the user confirms deletion", async () => {
  const confirm = jest
    .spyOn(window, "confirm")
    .mockReturnValueOnce(false)
    .mockReturnValue(true);
  await render(h(AdminCategoriesPage));
  const remove = screen.getByRole("button", { name: "حذف دسته‌بندی" });
  await act(async () => fireEvent.click(remove));
  expect(api.delete).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(remove));
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(api.delete).toHaveBeenCalledWith("/categories/cat-1");
  expect(screen.queryByText(category.name)).toBeNull();
});
