/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
jest.mock("next/navigation", () => ({ useRouter: jest.fn() }));
jest.mock("@/lib/auth-context", () => ({ useAuth: jest.fn() }));
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  api: { post: jest.fn() },
}));
jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

const { createElement: h } = require("react");
const { fireEvent, screen } = require("@testing-library/dom");
const {
  RentNowCard,
} = require("../../../../src/components/gear/rent-now-card");
const { render, act } = require("../../../support/render.cjs");
const { api, ApiRequestError } = require("@/lib/api");
const { useAuth } = require("@/lib/auth-context");
const { useRouter } = require("next/navigation");
const { toast } = require("sonner");
const { formatToman, formatDays } = require("@/lib/format");

const item = {
  id: "gear-3",
  slug: "digital-camera",
  availability: "AVAILABLE",
  pricePerDay: 2_500_000,
};
const push = jest.fn();
const rent = () => screen.getByRole("button", { name: "رزرو کنید" });
const startInput = () => screen.getByLabelText("تحویل");
const endInput = () => screen.getByLabelText("بازگشت");

async function dates(start, end) {
  await act(async () =>
    fireEvent.change(startInput(), { target: { value: start } }),
  );
  await act(async () =>
    fireEvent.change(endInput(), { target: { value: end } }),
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  api.post.mockReset().mockResolvedValue({ data: { id: "order-1" } });
  useAuth.mockReturnValue({ user: { id: "customer-1" } });
  useRouter.mockReturnValue({ push });
});

test.each(["RENTED", "MAINTENANCE"])(
  "blocks submission for %s gear with otherwise valid dates",
  async (availability) => {
    await render(h(RentNowCard, { gear: { ...item, availability } }));
    await dates("2030-10-10", "2030-10-12");
    expect(screen.getByText("در حال حاضر ناموجود")).toBeTruthy();
    expect(screen.getByRole("button", { name: "ناموجود" }).disabled).toBe(true);
    expect(api.post).not.toHaveBeenCalled();
  },
);

test.each(["2030-10-10", "2030-10-09"])(
  "requires a return date after the start (%s)",
  async (end) => {
    await render(h(RentNowCard, { gear: item }));
    expect(rent().disabled).toBe(true);
    expect(endInput().disabled).toBe(true);
    await dates("2030-10-10", end);
    expect(rent().disabled).toBe(true);
    expect(screen.queryByText("جمع کل")).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  },
);

test("moving the start past an existing return clears the return field", async () => {
  await render(h(RentNowCard, { gear: item }));
  await dates("2030-10-10", "2030-10-12");
  expect(rent().disabled).toBe(false);
  await act(async () =>
    fireEvent.change(startInput(), { target: { value: "2030-10-13" } }),
  );
  expect(endInput().value).toBe("");
  expect(endInput().min).toBe("2030-10-13");
  expect(rent().disabled).toBe(true);
});

test("a guest with valid dates is sent to sign in without creating a rental", async () => {
  useAuth.mockReturnValue({ user: null });
  await render(h(RentNowCard, { gear: item }));
  await dates("2030-10-10", "2030-10-12");
  await act(async () => fireEvent.click(rent()));
  expect(push).toHaveBeenCalledWith("/login?next=/gear/digital-camera");
  expect(toast.info).toHaveBeenCalled();
  expect(api.post).not.toHaveBeenCalled();
});

test.each([
  ["2030-10-11", 1],
  ["2030-10-14", 4],
])("submits %s for %i days and shows the matching total", async (end, days) => {
  const start = "2030-10-10";
  await render(h(RentNowCard, { gear: item }));
  await dates(start, end);
  expect(screen.getByText("جمع کل").nextElementSibling.textContent).toBe(
    formatToman(item.pricePerDay * days),
  );
  await act(async () => fireEvent.click(rent()));
  expect(api.post).toHaveBeenCalledWith("/rentals", {
    startDate: new Date(start + "T10:00:00").toISOString(),
    endDate: new Date(end + "T10:00:00").toISOString(),
    notes: "",
    items: [{ gearItemId: item.id, quantity: 1 }],
  });
  expect(toast.success).toHaveBeenCalledWith(
    expect.stringContaining(formatDays(days)),
  );
  expect(push).toHaveBeenCalledWith("/dashboard/customer");
});

test.each([
  [new ApiRequestError("Date just booked", 409), "Date just booked"],
  [new Error("Offline"), "ثبت درخواست اجاره ممکن نشد."],
])(
  "reports a failed booking and permits retry: %s",
  async (failure, message) => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    api.post.mockRejectedValueOnce(failure);
    await render(h(RentNowCard, { gear: item }));
    await dates("2030-10-10", "2030-10-12");
    await act(async () => fireEvent.click(rent()));
    expect(toast.error).toHaveBeenCalledWith(message);
    expect(push).not.toHaveBeenCalled();
    expect(rent().disabled).toBe(false);
    await act(async () => fireEvent.click(rent()));
    expect(api.post).toHaveBeenCalledTimes(2);
    expect(push).toHaveBeenCalledWith("/dashboard/customer");
  },
);

test("prevents a second submission while the first one is pending", async () => {
  let resolve;
  api.post.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    }),
  );
  await render(h(RentNowCard, { gear: item }));
  await dates("2030-10-10", "2030-10-12");
  await act(async () => fireEvent.click(rent()));
  expect(rent().disabled).toBe(true);
  await act(async () => fireEvent.click(rent()));
  expect(api.post).toHaveBeenCalledTimes(1);
  await act(async () => resolve({}));
  expect(rent().disabled).toBe(false);
});
