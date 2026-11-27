/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("@/lib/auth-context", () => ({ useAuth: jest.fn() }));
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { put: jest.fn() },
}));
jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const { createElement: h } = require("react");
const { fireEvent, screen } = require("@testing-library/dom");
const {
  ProfileForm,
} = require("../../../../src/components/dashboard/profile-form");
const { act, render } = require("../../../support/render.cjs");
const { api, ApiRequestError } = require("@/lib/api");
const { useAuth } = require("@/lib/auth-context");
const { toast } = require("sonner");

const user = {
  id: "customer-1",
  name: "Customer",
  email: "customer@example.test",
};
const nameField = () => screen.getByLabelText("نام کامل");
const avatarField = () => screen.getByLabelText("آدرس تصویر پروفایل");
const save = () =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "ذخیره تغییرات" }));
  });
const change = (field, value) =>
  act(async () => {
    fireEvent.change(field, { target: { value } });
  });

beforeEach(() => {
  jest.clearAllMocks();
  api.put.mockReset().mockResolvedValue({});
  useAuth.mockReturnValue({ loading: false, user });
});

test.each([
  ["", {}],
  [
    "https://example.test/avatar.jpg",
    { avatar: "https://example.test/avatar.jpg" },
  ],
])(
  "saves a trimmed name and conditionally includes avatar %s",
  async (avatar, extra) => {
    await render(h(ProfileForm));
    expect(screen.getByLabelText("ایمیل").disabled).toBe(true);
    await change(nameField(), "  New Name  ");
    await change(avatarField(), avatar);
    await save();
    expect(api.put).toHaveBeenCalledWith("/users/me", {
      name: "New Name",
      ...extra,
    });
    expect(nameField().value).toBe("New Name");
    expect(avatarField().value).toBe(avatar);
    expect(toast.success).toHaveBeenCalled();
  },
);

test.each([
  ["X", "", "نام باید حداقل ۲ حرف باشد"],
  ["Valid Name", "invalid-image", "باید یک آدرس معتبر باشد"],
])(
  "validates name %s and avatar %s before calling the server",
  async (name, avatar, message) => {
    await render(h(ProfileForm));
    await change(nameField(), name);
    await change(avatarField(), avatar);
    await save();
    expect(screen.getByText(message)).toBeTruthy();
    expect(api.put).not.toHaveBeenCalled();
  },
);

test.each([
  [new ApiRequestError("Name in use", 409), "Name in use"],
  [new Error("Network failure"), "Network failure"],
  [null, "به‌روزرسانی پروفایل ممکن نشد."],
])(
  "keeps the user edits and lets them retry after a failed update %#",
  async (failure, text) => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    api.put.mockRejectedValueOnce(failure);
    await render(h(ProfileForm));
    await change(nameField(), "Changes to keep");
    await save();
    expect(toast.error).toHaveBeenCalledWith(text);
    expect(toast.success).not.toHaveBeenCalled();
    expect(nameField().value).toBe("Changes to keep");
    await save();
    expect(api.put).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalled();
  },
);

test("keeps the editable form absent when authentication has no user", async () => {
  useAuth.mockReturnValue({ loading: false, user: null });
  await render(h(ProfileForm));
  expect(screen.queryByLabelText("نام کامل")).toBeNull();
  expect(api.put).not.toHaveBeenCalled();
});
