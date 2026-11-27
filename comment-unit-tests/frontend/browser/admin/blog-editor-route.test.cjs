/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn() },
}));
jest.mock("next/navigation", () => ({ useParams: jest.fn() }));
jest.mock("@/components/dashboard/BlogForm", () => ({
  BlogForm: jest.fn(({ existing }) =>
    require("react").createElement("p", null, existing.title),
  ),
}));

const { createElement: h } = require("react");
const { screen } = require("@testing-library/dom");
const EditBlog = require("@/app/dashboard/admin/blog/[id]/edit/page").default;
const { BlogForm } = require("@/components/dashboard/BlogForm");
const { api, ApiRequestError } = require("@/lib/api");
const { useParams } = require("next/navigation");
const { act, render } = require("../../../support/render.cjs");

beforeEach(() => {
  jest.clearAllMocks();
  useParams.mockReturnValue({ id: "post-8" });
});

test.each([
  ["draft", { id: "draft-2", title: "Film camera guide", isPublished: false }],
  [
    "published post",
    { id: "public-3", title: "Lighting tips", isPublished: true },
  ],
])(
  "loads the %s and passes the complete object to the editor",
  async (_, post) => {
    useParams.mockReturnValue({ id: post.id });
    let finish;
    api.get.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const container = await render(h(EditBlog));
    expect(container.querySelector(".animate-pulse")).toBeTruthy();
    expect(BlogForm).not.toHaveBeenCalled();
    await act(async () => {
      finish(post);
    });
    expect(api.get).toHaveBeenCalledWith("/admin/blog/" + post.id);
    expect(screen.getByText(post.title)).toBeTruthy();
    expect(container.querySelector(".animate-pulse")).toBeNull();
    expect(BlogForm.mock.lastCall[0]).toEqual({ existing: post });
  },
);

test.each([
  [
    "API error",
    () =>
      api.get.mockRejectedValueOnce(new ApiRequestError("Post missing", 404)),
    "Post missing",
  ],
  [
    "connection failure",
    () => api.get.mockRejectedValueOnce(new Error("Offline")),
    "Failed to load data",
  ],
  ["empty result", () => api.get.mockResolvedValueOnce(null), "نوشته پیدا نشد"],
])("shows the correct editor error for %s", async (_, respond, message) => {
  respond();
  await render(h(EditBlog));
  expect(api.get).toHaveBeenCalledWith("/admin/blog/post-8");
  expect(screen.getByText(message)).toBeTruthy();
  expect(BlogForm).not.toHaveBeenCalled();
});
