/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
const {
  formatDays,
  formatJalali,
  formatJalaliRange,
  formatJalaliWeekday,
  formatRelative,
  formatToman,
  normalizeFa,
  parseDigits,
  toEnDigits,
  toFaDigits,
} = require("../../src/lib/format");
const { formatDate } = require("../../src/lib/utils");
const { categoryIconMap } = require("../../src/lib/category-icons");
const {
  availabilityLabel,
  paymentStatusLabel,
  rentalStatusLabel,
  roleLabel,
} = require("../../src/lib/labels");
const { categories } = require("../../src/lib/content");
const { Aperture, Lightbulb, Mic, Plane, Speaker } = require("lucide-react");

test.each([
  ["۰۹۱۲-٣٤٥ ۶۷۸۹", "09123456789"],
  ["۲٬۵۰۰،۰۰۰ ریال", "2500000"],
  ["No digits", ""],
])("extracts the digits from %s", (input, output) => {
  expect(parseDigits(input)).toBe(output);
});

test("preserves surrounding text when converting between digit scripts", () => {
  expect(toEnDigits("مدل A-٢۵")).toBe("مدل A-25");
  expect(toFaDigits("مدل A-25")).toBe("مدل A-۲۵");
});

test("normalizes Arabic letters, digits, diacritics and ZWNJ for Persian search", () => {
  expect(normalizeFa("  كِتاب‌ي  مدل ٢۵  PRO ")).toBe("کتاب ی مدل 25 pro");
});

test("converts integer Rial to rounded Toman and optionally omits the unit", () => {
  expect(formatToman(2_500_000)).toBe("۲۵۰٬۰۰۰\u00a0تومان");
  expect(formatToman(15, false)).toBe("۲");
  expect(formatDays(3)).toBe("۳\u00a0روز");
});

test("reads calendar dates as UTC midnight and formats the weekday in Persian order", () => {
  const date = "2026-10-08";
  expect(formatJalali(date)).toBe(
    formatJalali(new Date("2026-10-08T00:00:00Z")),
  );
  expect(formatJalaliWeekday(date)).toBe("پنجشنبه، ۱۶ مهر ۱۴۰۵");
  expect(formatDate(date)).toBe(formatJalali(date));
});

test("shortens a range within one Jalali month and keeps full dates across months", () => {
  expect(formatJalaliRange("2026-10-08", "2026-10-10")).toBe(
    "۱۶ تا ۱۸ مهر ۱۴۰۵",
  );
  expect(formatJalaliRange("2026-10-08", "2026-11-08")).toBe(
    "۱۶ مهر ۱۴۰۵ تا ۱۷ آبان ۱۴۰۵",
  );
  expect(formatJalaliRange("2026-10-08", "2026-10-08")).toBe("۱۶ مهر ۱۴۰۵");
});

test.each([
  ["2026-10-08T09:00:00Z", "۳ ساعت پیش"],
  ["2026-10-07T12:00:00Z", "دیروز"],
  ["2026-10-10T12:00:00Z", "پس‌فردا"],
])("formats %s relative to a fixed date in Persian", (date, label) => {
  expect(formatRelative(date, new Date("2026-10-08T12:00:00Z"))).toBe(label);
});

test("resolves demo category slugs and preserves legacy photo-gear icons", () => {
  for (const { icon } of categories) {
    expect(icon).toMatch(/^[a-z-]+$/);
    expect(categoryIconMap[icon]).toBeDefined();
  }
  expect(categoryIconMap).toMatchObject({
    aperture: Aperture,
    lightbulb: Lightbulb,
    mic: Mic,
    plane: Plane,
    speaker: Speaker,
  });
});

test.each([
  [roleLabel, ["ADMIN", "CUSTOMER", "PROVIDER"]],
  [availabilityLabel, ["AVAILABLE", "MAINTENANCE", "RENTED"]],
  [
    rentalStatusLabel,
    ["CANCELLED", "CONFIRMED", "PAID", "PICKED_UP", "PLACED", "RETURNED"],
  ],
  [paymentStatusLabel, ["COMPLETED", "FAILED", "PENDING"]],
])("provides a Persian label for each supported value", (labels, keys) => {
  expect(Object.keys(labels).sort()).toEqual(keys);
  for (const label of Object.values(labels)) {
    expect(label).toMatch(/[\u0600-\u06ff]/);
  }
});
