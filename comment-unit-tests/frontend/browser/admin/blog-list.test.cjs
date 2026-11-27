/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}));
jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const AdminBlog = require("@/app/dashboard/admin/blog/page").default;
const { ApiRequestError, api } = require("@/lib/api");
const { toast } = require("sonner");
const { act, render } = require("../../../support/render.cjs");

const draft = {
  id: "draft",
  title: "Film guide",
  category: "Equipment",
  updatedAt: "2026-07-01",
  isPublished: false,
};
const published = {
  ...draft,
  id: "live",
  title: "Lighting guide",
  isPublished: true,
};
const path = "/admin/blog?page=1&limit=10";
const row = (title) =>
  within(screen.getByRole("row", { name: new RegExp(title) }));
const click = (element) =>
  act(async () => {
    fireEvent.click(element);
  });
const chooseTab = (name) =>
  act(async () => {
    fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
  });

beforeEach(() => {
  jest.resetAllMocks();
  api.get.mockResolvedValue({ data: [draft, published] });
  jest.spyOn(console, "log").mockImplementation(() => {});
});

test.each([
  [
    "Film guide",
    draft,
    "انتشار",
    "publish",
    "نوشته منتشر شد",
    "بازگشت به پیش‌نویس",
  ],
  [
    "Lighting guide",
    published,
    "بازگشت به پیش‌نویس",
    "unpublish",
    "به پیش‌نویس بازگشت",
    "انتشار",
  ],
])(
  "changes publication for %s and reloads its row",
  async (_, post, action, operation, message, newAction) => {
    api.patch.mockResolvedValueOnce(null);
    api.get
      .mockResolvedValueOnce({ data: [draft, published] })
      .mockResolvedValueOnce({
        data: [{ ...post, isPublished: !post.isPublished }],
      });
    await render(h(AdminBlog));
    expect(row(post.title).getByRole("link").getAttribute("href")).toBe(
      "/dashboard/admin/blog/" + post.id + "/edit",
    );
    await click(row(post.title).getByRole("button", { name: action }));
    expect(api.patch).toHaveBeenCalledWith(
      "/admin/blog/" + post.id + "/" + operation,
    );
    expect(toast.success).toHaveBeenCalledWith(message);
    expect(api.get.mock.calls).toEqual([[path], [path]]);
    expect(
      row(post.title).getByRole("button", { name: newAction }),
    ).toBeTruthy();
  },
);

test.each([
  [
    "Film guide",
    draft,
    "انتشار",
    new ApiRequestError("Publishing denied", 403),
    "Publishing denied",
  ],
  [
    "Lighting guide",
    published,
    "بازگشت به پیش‌نویس",
    new Error("Offline"),
    "به‌روزرسانی نوشته ممکن نشد",
  ],
])(
  "preserves %s when the publication request fails",
  async (_, post, action, error, message) => {
    api.patch.mockRejectedValueOnce(error);
    await render(h(AdminBlog));
    await click(row(post.title).getByRole("button", { name: action }));
    expect(toast.error).toHaveBeenCalledWith(message);
    expect(toast.success).not.toHaveBeenCalled();
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(row(post.title).getByRole("button", { name: action })).toBeTruthy();
  },
);

test.each([
  ["Film guide", draft, new ApiRequestError("Post locked", 409), "Post locked"],
  ["Lighting guide", published, new Error("Offline"), "حذف نوشته ممکن نشد"],
])(
  "cancels deletion of %s, then recovers from a rejected deletion",
  async (_, post, error, message) => {
    api.delete.mockRejectedValueOnce(error).mockResolvedValueOnce(null);
    const remaining = post === draft ? published : draft;
    api.get
      .mockResolvedValueOnce({ data: [draft, published] })
      .mockResolvedValueOnce({ data: [remaining] });
    await render(h(AdminBlog));
    const openDialog = () =>
      click(row(post.title).getByRole("button", { name: "" }));
    const dialogButton = (name) =>
      within(screen.getByRole("alertdialog")).getByRole("button", { name });

    await openDialog();
    expect(screen.getByRole("alertdialog").textContent).toContain(post.title);
    await click(dialogButton("انصراف"));
    expect(api.delete).not.toHaveBeenCalled();

    await openDialog();
    await click(dialogButton("حذف"));
    expect(toast.error).toHaveBeenCalledWith(message);
    expect(screen.getByText(post.title)).toBeTruthy();
    expect(api.get).toHaveBeenCalledTimes(1);

    await openDialog();
    await click(dialogButton("حذف"));
    expect(api.delete.mock.calls).toEqual(
      Array.from({ length: 2 }, () => ["/admin/blog/" + post.id]),
    );
    expect(toast.success).toHaveBeenCalledWith("نوشته حذف شد");
    expect(screen.queryByText(post.title)).toBeNull();
    expect(screen.getByText(remaining.title)).toBeTruthy();
  },
);

test.each([
  ["منتشر شده", "PUBLISHED", published],
  ["پیش‌نویس", "DRAFT", draft],
])(
  "resets pagination when the %s filter is selected",
  async (label, status, post) => {
    api.get
      .mockResolvedValueOnce({
        data: [draft],
        meta: { page: 1, totalPages: 3 },
      })
      .mockResolvedValueOnce({
        data: [published],
        meta: { page: 2, totalPages: 3 },
      })
      .mockResolvedValueOnce({ data: [post], meta: { page: 1, totalPages: 1 } })
      .mockResolvedValueOnce({ data: [draft, published] });
    await render(h(AdminBlog));
    await click(screen.getByRole("button", { name: "صفحه بعدی" }));
    expect(api.get).toHaveBeenLastCalledWith("/admin/blog?page=2&limit=10");
    await chooseTab(label);
    expect(api.get).toHaveBeenLastCalledWith(path + "&status=" + status);
    expect(screen.getByText(post.title)).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "صفحه‌بندی" })).toBeNull();
    await chooseTab("همه");
    expect(api.get).toHaveBeenLastCalledWith(path);
    expect(screen.getByText(draft.title)).toBeTruthy();
    expect(screen.getByText(published.title)).toBeTruthy();
  },
);
