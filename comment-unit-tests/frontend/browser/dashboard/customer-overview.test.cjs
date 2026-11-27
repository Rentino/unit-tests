/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
jest.mock("@/lib/api", () => ({ api: { get: jest.fn() } }));

const { createElement: h } = require("react");
const { fireEvent, screen, within } = require("@testing-library/dom");
const CustomerOverview = require("@/app/dashboard/customer/page").default;
const { api } = require("@/lib/api");
const { rentalOrders, paymentHistory } = require("@/lib/content");
const { formatJalali, formatNumber, formatToman } = require("@/lib/format");
const { rentalStatusLabel, paymentStatusLabel } = require("@/lib/labels");
const { act, render } = require("../../../support/render.cjs");

const order = {
  id: "early",
  startDate: "2026-07-01",
  endDate: "2026-07-03",
  totalAmount: "200000",
  status: "CONFIRMED",
};
const expectedRequests = [["/rentals?limit=100"], ["/payments?limit=100"]];
const stat = (label) => screen.getByText(label).nextElementSibling.textContent;
const row = (label) => within(screen.getByText(label).closest("tr"));
const chooseTab = (name) =>
  act(async () => {
    fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
  });

beforeEach(() => {
  jest.resetAllMocks();
});

test("counts active rentals, selects the earliest upcoming one, and filters order actions", async () => {
  api.get
    .mockResolvedValueOnce({
      data: [
        {
          ...order,
          id: "late",
          startDate: "2026-08-01",
          status: "PAID",
          gear: { name: "Flash", image: "/flash.jpg" },
        },
        {
          ...order,
          items: [{ gear: { title: "Prime Lens", images: ["/lens.jpg"] } }],
        },
        {
          ...order,
          id: "pickup",
          status: "PICKED_UP",
          gearTitle: "Light Meter",
        },
        { ...order, id: "returned", status: "RETURNED", gearTitle: "Tripod" },
        { ...order, id: "placed", status: "PLACED", totalAmount: "invalid" },
      ],
    })
    .mockResolvedValueOnce({
      data: [
        {
          id: "completed",
          amount: "100000",
          status: "COMPLETED",
          paidAt: "2026-06-08",
        },
        {
          id: "success",
          amount: 200000,
          status: "SUCCESS",
          createdAt: "2026-06-09",
        },
        {
          id: "paid",
          amount: 300000,
          status: "PAID",
          transactionId: "R-43",
          method: "Card",
        },
        { id: "pending", amount: 800000, status: "PENDING" },
        { id: "failed", amount: 900000, status: "FAILED" },
        { id: "unmapped", amount: "invalid", status: "REVERSED" },
        { id: "missing", amount: 10 },
      ],
    });
  await render(h(CustomerOverview));

  expect(api.get.mock.calls).toEqual(expectedRequests);
  expect(stat("اجاره‌های فعال")).toBe(formatNumber(3));
  expect(stat("مجموع پرداختی")).toBe(formatToman(600000));
  expect(stat("تحویل بعدی")).toBe(formatJalali(order.startDate));
  expect(stat("نظرهای باقی‌مانده")).toBe(formatNumber(1));

  expect(
    row("Prime Lens").getByRole("img", { name: "Prime Lens" }),
  ).toBeTruthy();
  expect(
    row("Prime Lens")
      .getByRole("link", { name: "پرداخت کن" })
      .getAttribute("href"),
  ).toBe("/dashboard/customer/orders/early/pay");
  expect(row("Flash").getByRole("img", { name: "Flash" })).toBeTruthy();
  expect(row("Tripod").getByRole("button", { name: "ثبت نظر" })).toBeTruthy();
  const unnamedOrder = screen.getByRole("row", { name: /کالا کالای اجاره‌ای/ });
  expect(within(unnamedOrder).getAllByRole("cell")[2].textContent).toBe(
    formatToman(0),
  );

  const checks = [
    [
      "completed",
      "پرداخت",
      paymentStatusLabel.COMPLETED,
      formatJalali("2026-06-08"),
    ],
    [
      "success",
      "پرداخت",
      paymentStatusLabel.COMPLETED,
      formatJalali("2026-06-09"),
    ],
    ["R-43", "Card", paymentStatusLabel.COMPLETED, "—"],
    ["pending", "پرداخت", paymentStatusLabel.PENDING, "—"],
    ["failed", "پرداخت", paymentStatusLabel.FAILED, "—"],
    ["unmapped", "پرداخت", "REVERSED", "—"],
    ["missing", "پرداخت", "—", "—"],
  ];
  for (const [id, method, status, date] of checks) {
    const cells = row(id)
      .getAllByRole("cell")
      .map((cell) => cell.textContent);
    expect([cells[1], cells[3], cells[4]]).toEqual([method, status, date]);
  }

  await chooseTab(rentalStatusLabel.CONFIRMED);
  expect(screen.getByText("Prime Lens")).toBeTruthy();
  expect(screen.queryByText("Tripod")).toBeNull();
  await chooseTab(rentalStatusLabel.RETURNED);
  expect(screen.getByText("Tripod")).toBeTruthy();
  expect(screen.queryByText("Prime Lens")).toBeNull();
  await chooseTab("همه");
  expect(screen.getByText("Prime Lens")).toBeTruthy();
  expect(screen.getByText("Tripod")).toBeTruthy();
});

test.each(["PLACED", "RETURNED"])(
  "shows no upcoming date and an empty active tab with only a %s rental",
  async (status) => {
    api.get
      .mockResolvedValueOnce({
        data: [
          {
            ...order,
            status,
            gearTitle: "Existing rental",
            image: "/cover.jpg",
          },
        ],
      })
      .mockResolvedValueOnce({
        data: [{ id: "failed", status: "FAILED", amount: "50000" }],
      });
    await render(h(CustomerOverview));
    expect(stat("تحویل بعدی")).toBe("—");
    expect(stat("اجاره‌های فعال")).toBe(formatNumber(0));
    expect(stat("مجموع پرداختی")).toBe(formatToman(0));
    expect(screen.getByRole("img", { name: "Existing rental" })).toBeTruthy();
    await chooseTab(rentalStatusLabel.PAID);
    expect(
      screen.getByText("هنوز اجاره‌ای با این وضعیت ثبت نشده است."),
    ).toBeTruthy();
    expect(screen.queryByText("Existing rental")).toBeNull();
  },
);

test.each([
  ["empty arrays", { data: [] }, { data: [] }],
  ["missing data", {}, {}],
  ["invalid data", { data: "unavailable" }, { data: null }],
])("uses rental and payment fixtures for %s", async (_, rentals, payments) => {
  api.get.mockResolvedValueOnce(rentals).mockResolvedValueOnce(payments);
  await render(h(CustomerOverview));
  expect(screen.getByText(rentalOrders[0].gearTitle)).toBeTruthy();
  expect(screen.getByText(paymentHistory[0].transactionId)).toBeTruthy();
  expect(api.get.mock.calls).toEqual(expectedRequests);
});

test.each(["/rentals?limit=100", "/payments?limit=100"])(
  "falls back on both tables when %s rejects",
  async (url) => {
    api.get.mockImplementation((path) =>
      path === url
        ? Promise.reject(new Error("Offline"))
        : Promise.resolve({
            data: [
              {
                ...order,
                gearTitle: "API-only row",
                transactionId: "API-only row",
              },
            ],
          }),
    );
    await render(h(CustomerOverview));
    expect(screen.getByText(rentalOrders[0].gearTitle)).toBeTruthy();
    expect(screen.getByText(paymentHistory[0].transactionId)).toBeTruthy();
    expect(screen.queryByText("API-only row")).toBeNull();
    expect(api.get.mock.calls).toEqual(expectedRequests);
  },
);
