/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("next/navigation", () => ({ useRouter: jest.fn() }));
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn() },
}));
jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));
jest.mock("@/components/ui/select", () =>
  require("../../../support/native-select.cjs"),
);

const { createElement: h } = require("react");
const { fireEvent, screen } = require("@testing-library/dom");
const { BlogForm } = require("../../../../src/components/dashboard/BlogForm");
const { act, render } = require("../../../support/render.cjs");
const { api, ApiRequestError } = require("@/lib/api");
const { useRouter } = require("next/navigation");
const { toast } = require("sonner");

const post = {
  id: "draft-1",
  title: "Title",
  excerpt: "Excerpt",
  content: "Body",
  category: "News",
  coverImage: "https://example.test/image.jpg",
};
const push = jest.fn();
const refresh = jest.fn();
const draftButton = "ذخیره به‌عنوان پیش‌نویس";
const publishButton = "انتشار";
const click = (name) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

beforeEach(() => {
  jest.resetAllMocks();
  useRouter.mockReturnValue({ push, refresh });
  api.get.mockResolvedValue({
    data: [{ id: "news", name: "News", slug: "news" }],
  });
  api.post.mockResolvedValue({ data: { id: "new-draft" } });
  api.put.mockResolvedValue({});
  api.patch.mockResolvedValue({});
  jest.spyOn(console, "error").mockImplementation(() => {});
});

test.each([
  new TypeError("Offline"),
  new ApiRequestError("Category fetch failed", 503),
])("recovers from a failed category request %#", async (failure) => {
  api.get.mockRejectedValue(failure);
  await render(h(BlogForm, { existing: post }));
  expect(toast.error).toHaveBeenCalledWith("بارگذاری دسته‌بندی‌ها ممکن نشد");
  expect(screen.getByRole("combobox").disabled).toBe(false);
  expect(api.put).not.toHaveBeenCalled();
});

test.each([
  [new ApiRequestError("Draft conflict", 409), "Draft conflict"],
  [new Error("Offline"), "ذخیره پیش‌نویس ممکن نشد"],
])(
  "leaves draft values intact and enables retry after a save error %#",
  async (failure, message) => {
    api.put.mockRejectedValueOnce(failure);
    await render(h(BlogForm, { existing: post }));
    await click(draftButton);
    expect(toast.error).toHaveBeenCalledWith(message);
    expect(screen.getByLabelText("عنوان").value).toBe("Title");
    expect(push).not.toHaveBeenCalled();
    expect(api.patch).not.toHaveBeenCalled();
    await click(draftButton);
    expect(api.put).toHaveBeenCalledTimes(2);
    expect(push).toHaveBeenCalledWith("/dashboard/admin/blog");
    expect(refresh).toHaveBeenCalledTimes(1);
  },
);

test.each([
  ["saving", "put", new ApiRequestError("Cannot save", 400), "Cannot save"],
  ["publishing", "patch", new TypeError("Offline"), "انتشار نوشته ممکن نشد"],
  [
    "publishing",
    "patch",
    new ApiRequestError("Cannot publish", 403),
    "Cannot publish",
  ],
])(
  "reports failures while %s and leaves the publish control enabled %#",
  async (_, call, failure, message) => {
    api[call].mockRejectedValueOnce(failure);
    await render(h(BlogForm, { existing: post }));
    await click(publishButton);
    expect(toast.error).toHaveBeenCalledWith(message);
    expect(push).not.toHaveBeenCalled();
    expect(api.patch).toHaveBeenCalledTimes(call === "patch" ? 1 : 0);
    expect(screen.getByRole("button", { name: publishButton }).disabled).toBe(
      false,
    );
  },
);

test.each(["", "x".repeat(201)])(
  "prevents publication when the title is invalid %#",
  async (title) => {
    await render(h(BlogForm, { existing: { ...post, title } }));
    await click(publishButton);
    expect(toast.error).toHaveBeenCalledWith("لطفاً خطاهای فرم را برطرف کنید");
    expect(api.patch).not.toHaveBeenCalled();
    expect(api.put).not.toHaveBeenCalled();
  },
);

test.each(["", "https://example.test/cover.png"])(
  "saves a new draft with optional cover %s",
  async (coverImage) => {
    await render(h(BlogForm));
    await act(async () => {
      for (const [label, value] of [
        ["عنوان", post.title],
        ["خلاصه", post.excerpt],
        ["محتوا", post.content],
        ["آدرس تصویر جلد (اختیاری)", coverImage],
      ]) {
        fireEvent.change(screen.getByLabelText(label), { target: { value } });
      }
      fireEvent.change(screen.getByRole("combobox"), {
        target: { value: post.category },
      });
    });
    await click(draftButton);
    expect(api.post).toHaveBeenCalledWith("/admin/blog", {
      title: post.title,
      excerpt: post.excerpt,
      content: post.content,
      category: post.category,
      coverImage: coverImage || undefined,
    });
    expect(api.patch).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith("/dashboard/admin/blog");
  },
);
