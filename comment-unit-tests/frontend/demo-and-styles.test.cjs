/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const { readFileSync } = require("node:fs");
const path = require("node:path");
const postcss = require("postcss");
const { formatToman } = require("../../src/lib/format");

afterEach(() => {
  jest.useRealTimers();
});

test("derives demo calendar dates in UTC and displays demo Rial amounts as Toman", () => {
  jest.useFakeTimers({ now: new Date("2026-10-08T20:45:00Z") });
  jest.isolateModules(() => {
    const { rentalOrders, paymentHistory } = require("../../src/lib/content");
    const [order] = rentalOrders;
    expect(order.startDate).toBe("2026-10-10");
    expect(order.endDate).toBe("2026-10-13");
    const payment = paymentHistory.find(({ orderId }) => orderId === order.id);
    expect(payment.paidAt).toBe("2026-10-07");
    expect(payment.amount).toBe(order.totalAmount);
    expect(formatToman(payment.amount)).toBe("۳٬۶۰۰٬۰۰۰\u00a0تومان");
  });
});

test("keeps Persian chip labels free of forced casing and letter spacing", () => {
  const filename = path.join(__dirname, "../../src/app/globals.css");
  const css = postcss.parse(readFileSync(filename, "utf8"), { from: filename });
  const declarations = new Map();
  css.walkRules(".exif-chip", (rule) => {
    rule.walkDecls((declaration) => {
      declarations.set(declaration.prop, declaration.value);
    });
  });
  expect(declarations.get("font-family")).toBe("var(--font-sans)");
  expect(declarations.get("text-transform") ?? "none").toBe("none");
  expect(declarations.get("letter-spacing") ?? "normal").toMatch(
    /^(normal|0(?:px|em|rem)?)$/,
  );
});
