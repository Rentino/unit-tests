/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const { act, render } = require("../../support/render.cjs");

const router = { push: jest.fn(), refresh: jest.fn() };
jest.mock("next/navigation", () => ({ useRouter: () => router }));
jest.mock("@/components/ui/select", () =>
  require("../../support/native-select.cjs"),
);
jest.mock("@/lib/auth-context", () => ({ useAuth: jest.fn() }));
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { get: jest.fn(), patch: jest.fn(), post: jest.fn(), put: jest.fn() },
}));
jest.mock("sonner", () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

const { BlogForm } = require("../../../src/components/dashboard/BlogForm");
const {
  ProfileForm,
} = require("../../../src/components/dashboard/profile-form");
const { GearForm } = require("../../../src/components/gear/gear-form");
const { api } = require("../../../src/lib/api");
const { useAuth } = require("../../../src/lib/auth-context");
const { categories, gearItems } = require("../../../src/lib/content");

const [category] = categories;
const post = {
  id: "post-1",
  title: "Rental checklist",
  excerpt: "Short summary",
  content: "The complete checklist",
  category: category.name,
};

beforeEach(() => {
  jest.clearAllMocks();
  api.get.mockResolvedValue({ success: true, data: categories });
});

async function clickButton(name) {
  await act(async () => fireEvent.click(screen.getByRole("button", { name })));
}

test("loads blog categories from the data envelope and saves an edited draft without publishing", async () => {
  await render(h(BlogForm, { existing: post }));
  expect(api.get).toHaveBeenCalledWith("/categories", { auth: false });
  expect(screen.getByRole("option", { name: category.name }).value).toBe(
    category.name,
  );
  await clickButton("ذخیره به‌عنوان پیش‌نویس");
  expect(api.put).toHaveBeenCalledWith(
    "/admin/blog/post-1",
    expect.objectContaining({ title: post.title, category: category.name }),
  );
  expect(api.patch).not.toHaveBeenCalled();
  expect(router.push).toHaveBeenCalledWith("/dashboard/admin/blog");
});

test("persists an existing post before requesting publication", async () => {
  await render(h(BlogForm, { existing: post }));
  await clickButton("انتشار");
  expect(api.put).toHaveBeenCalledWith(
    "/admin/blog/post-1",
    expect.objectContaining({ content: post.content }),
  );
  expect(api.patch).toHaveBeenCalledWith("/admin/blog/post-1/publish");
  expect(api.put.mock.invocationCallOrder[0]).toBeLessThan(
    api.patch.mock.invocationCallOrder[0],
  );
});

test.failing(
  "publishes a new post with the ID returned in the backend envelope",
  async () => {
    api.post.mockResolvedValue({ success: true, data: { id: "new-post" } });
    await render(h(BlogForm));
    await act(async () => {
      fireEvent.change(screen.getByLabelText("عنوان"), {
        target: { value: post.title },
      });
      fireEvent.change(screen.getByLabelText("خلاصه"), {
        target: { value: post.excerpt },
      });
      fireEvent.change(screen.getByLabelText("محتوا"), {
        target: { value: post.content },
      });
      fireEvent.change(screen.getByRole("combobox"), {
        target: { value: category.name },
      });
    });
    await clickButton("انتشار");
    expect(api.post).toHaveBeenCalledWith(
      "/admin/blog",
      expect.objectContaining({ title: post.title }),
    );
    expect(api.patch).toHaveBeenCalledWith("/admin/blog/new-post/publish");
  },
);

test("loads the gear form category options and preserves the current listing selection", async () => {
  const [gear] = gearItems;
  await render(h(GearForm, { initialGear: gear }));
  expect(api.get).toHaveBeenCalledWith("/categories", { auth: false });
  expect(screen.getAllByRole("option").map((option) => option.value)).toContain(
    gear.categoryId,
  );
  expect(screen.getByRole("combobox").value).toBe(gear.categoryId);
  expect(screen.getByLabelText("عنوان").value).toBe(gear.title);
});

test("updates listing images and sends the edited listing with its specifications", async () => {
  const imageURL = "https://example.test/replacement.jpg";
  const originalURL = "https://example.test/original.jpg";
  const gear = {
    ...gearItems[0],
    images: [originalURL],
    specs: { "Gear type": "  Manual  " },
  };
  await render(h(GearForm, { initialGear: gear }));
  const imageInputs = () =>
    screen.getAllByPlaceholderText("https://example.com/image.jpg");
  await clickButton("افزودن تصویر");
  const [original, additional] = imageInputs();
  await act(async () =>
    fireEvent.change(additional, { target: { value: imageURL } }),
  );
  await act(async () =>
    fireEvent.click(within(original.parentElement).getByRole("button")),
  );
  expect(imageInputs().map(({ value }) => value)).toEqual([imageURL]);
  await clickButton("ذخیره تغییرات");
  expect(api.put).toHaveBeenCalledWith(
    `/provider/gear/${gear.id}`,
    expect.objectContaining({
      name: gear.title,
      categoryId: gear.categoryId,
      images: [imageURL],
      pricePerDay: gear.pricePerDay,
      specifications: { "Gear type": "Manual" },
    }),
  );
  expect(router.push).toHaveBeenCalledWith("/dashboard/provider/gear");
});

test("waits for auth, then synchronizes editable profile fields when the user changes", async () => {
  useAuth.mockReturnValue({ loading: true, user: null });
  await render(h(ProfileForm));
  expect(screen.queryByRole("textbox", { name: "نام کامل" })).toBeNull();
  const user = {
    name: "First Member",
    email: "first@example.test",
    avatar: "https://example.test/avatar.png",
  };
  useAuth.mockReturnValue({ loading: false, user });
  await render(h(ProfileForm));
  expect(screen.getByLabelText("نام کامل").value).toBe(user.name);
  expect(screen.getByLabelText("آدرس تصویر پروفایل").value).toBe(user.avatar);
  const nextUser = { name: "Next Member", email: "next@example.test" };
  useAuth.mockReturnValue({ loading: false, user: nextUser });
  await render(h(ProfileForm));
  expect(screen.getByLabelText("نام کامل").value).toBe(nextUser.name);
  expect(screen.getByLabelText("آدرس تصویر پروفایل").value).toBe("");
});
