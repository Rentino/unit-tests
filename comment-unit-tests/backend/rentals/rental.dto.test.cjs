/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
const { plainToInstance } = require("class-transformer");
const { validateSync } = require("class-validator");
const {
  CreateRentalDto,
  RentalItemInputDto,
  UpdateRentalStatusDto,
  AdminRentalQueryDto,
} = require("../../../backend/src/rentals/dto/rental.dto");

const gearId = "96e18c02-4fdf-4b71-8bce-6a104d021a04";
const rental = {
  startDate: "2026-12-01",
  endDate: "2026-12-04",
  items: [{ gearItemId: gearId }],
};

test.each([
  ["canonical ID and default quantity", rental.items, [1]],
  ["alias and maximum quantity", [{ gearId, quantity: "20" }], [20]],
  [
    "two items with different quantities",
    [
      { gearId, quantity: 2 },
      { gearItemId: gearId, quantity: "3" },
    ],
    [2, 3],
  ],
])("accepts rental items with %s", (_, items, quantities) => {
  const dto = plainToInstance(CreateRentalDto, { ...rental, items });
  expect(validateSync(dto)).toEqual([]);
  expect(dto.items.every((item) => item instanceof RentalItemInputDto)).toBe(
    true,
  );
  expect(dto.items.map(({ quantity }) => quantity)).toEqual(quantities);
});

test.each([
  ["startDate", "soon", "isIso8601"],
  ["endDate", "yesterday", "isIso8601"],
  ["notes", 23, "isString"],
  ["notes", "x".repeat(501), "maxLength"],
  ["items", [], "arrayMinSize"],
  ["items", "no gear", "isArray"],
])("rejects invalid rental field %s %#", (field, value, constraint) => {
  const errors = validateSync(
    plainToInstance(CreateRentalDto, { ...rental, [field]: value }),
  );
  expect(errors).toHaveLength(1);
  expect(errors[0].property).toBe(field);
  expect(errors[0].constraints).toHaveProperty(constraint);
});

test.each([
  ["gearItemId", "invalid", "isUuid"],
  ["gearId", 123, "isUuid"],
  ["quantity", "0", "min"],
  ["quantity", 21, "max"],
  ["quantity", "1.5", "isInt"],
])(
  "reports the invalid %s field on a nested item %#",
  (field, value, constraint) => {
    const items = [
      { gearItemId: gearId },
      { gearItemId: gearId, [field]: value },
    ];
    const [error] = validateSync(
      plainToInstance(CreateRentalDto, { ...rental, items }),
    );
    expect(error.property).toBe("items");
    expect(error.children).toHaveLength(1);
    expect(error.children[0].property).toBe("1");
    expect(error.children[0].children[0]).toMatchObject({
      property: field,
      constraints: { [constraint]: expect.any(String) },
    });
  },
);

test.each([
  ["CONFIRMED", true],
  ["PICKED_UP", true],
  ["RETURNED", true],
  ["CANCELLED", true],
  ["PLACED", false],
  ["PAID", false],
  ["unknown", false],
])("validates %s as a user-driven transition", (status, accepted) => {
  const errors = validateSync(
    plainToInstance(UpdateRentalStatusDto, { status }),
  );
  expect(errors.map(({ property }) => property)).toEqual(
    accepted ? [] : ["status"],
  );
});

test.each([
  ["defaults", {}, 1, 20, 0],
  [
    "the largest page size",
    { page: "2", limit: "100", status: "PAID", customerId: "customer-1" },
    2,
    100,
    100,
  ],
])("accepts %s for the admin rental query", (_, input, page, limit, skip) => {
  const dto = plainToInstance(AdminRentalQueryDto, input);
  expect(validateSync(dto)).toEqual([]);
  expect(dto).toMatchObject({ page, limit, skip });
});

test.each([
  ["page", "0"],
  ["limit", "101"],
  ["limit", "-2"],
  ["status", "MISSING"],
  ["customerId", false],
])("rejects invalid admin query field %s %#", (field, value) => {
  const errors = validateSync(
    plainToInstance(AdminRentalQueryDto, { [field]: value }),
  );
  expect(errors.map(({ property }) => property)).toEqual([field]);
});
