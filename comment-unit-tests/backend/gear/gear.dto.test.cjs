/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
const { plainToInstance } = require("class-transformer");
const { validateSync } = require("class-validator");
const {
  CreateGearDto,
  UpdateGearDto,
  AdminUpdateGearDto,
  GearQueryDto,
} = require("../../../backend/src/gear/dto/gear.dto");

const listing = {
  name: "Film Camera",
  description: "35mm camera",
  categoryId: "96e18c02-4fdf-4b71-8bce-6a104d021a04",
  pricePerDay: "250000",
  stock: "2",
};

test.each([
  ["basic listing", listing, 250000, 2, []],
  [
    "out of stock",
    {
      ...listing,
      pricePerDay: "1",
      stock: 0,
      images: ["/camera.jpg"],
      specifications: { film: "35mm" },
    },
    1,
    0,
    ["/camera.jpg"],
  ],
])(
  "accepts a %s and converts numeric fields",
  (_, input, price, stock, images) => {
    const dto = plainToInstance(CreateGearDto, input);
    expect(validateSync(dto)).toEqual([]);
    expect(dto).toMatchObject({ pricePerDay: price, stock, images });
  },
);

test.each([
  ["name", "x", "minLength"],
  ["name", "x".repeat(121), "maxLength"],
  ["description", false, "isString"],
  ["description", "x".repeat(2001), "maxLength"],
  ["categoryId", "cameras", "isUuid"],
  ["brand", "x".repeat(81), "maxLength"],
  ["images", "camera.jpg", "isArray"],
  ["images", [42], "isString"],
  ["pricePerDay", "2.5", "isInt"],
  ["pricePerDay", "0", "min"],
  ["stock", "2.4", "isInt"],
  ["stock", "-1", "min"],
  ["specifications", [], "isObject"],
])("rejects %s under the %p input rule %#", (field, value, constraint) => {
  const errors = validateSync(
    plainToInstance(CreateGearDto, { ...listing, [field]: value }),
  );
  expect(errors).toHaveLength(1);
  expect(errors[0].property).toBe(field);
  expect(errors[0].constraints).toHaveProperty(constraint);
});

test.each([{}, { stock: "3" }, { pricePerDay: "140000", brand: "Nikon" }])(
  "accepts partial provider changes %#",
  (input) => {
    expect(validateSync(plainToInstance(UpdateGearDto, input))).toEqual([]);
  },
);

test.each([true, false, undefined, "false"])(
  "validates the admin visibility value %p",
  (isActive) => {
    const errors = validateSync(
      plainToInstance(AdminUpdateGearDto, { isActive }),
    );
    expect(errors.map(({ property }) => property)).toEqual(
      typeof isActive === "string" ? ["isActive"] : [],
    );
  },
);

test.each([
  [
    "defaults",
    {},
    {
      page: 1,
      limit: 20,
      skip: 0,
      term: undefined,
      includeInactive: undefined,
    },
  ],
  [
    "search takes precedence",
    {
      page: "3",
      limit: "6",
      search: "lens",
      q: "camera",
      includeInactive: true,
      minPrice: "0",
      maxPrice: "10000",
    },
    {
      page: 3,
      limit: 6,
      skip: 12,
      term: "lens",
      includeInactive: true,
      minPrice: 0,
      maxPrice: 10000,
    },
  ],
  [
    "search alias and string flag",
    { q: "camera", includeInactive: "true", sort: "price-desc" },
    { term: "camera", includeInactive: true, sort: "price-desc" },
  ],
  ["false flag", { includeInactive: "false" }, { includeInactive: false }],
  [
    "unsupported flag spelling",
    { includeInactive: "yes" },
    { includeInactive: false },
  ],
])("transforms a gear query with %s", (_, input, expected) => {
  const dto = plainToInstance(GearQueryDto, input);
  expect(validateSync(dto)).toEqual([]);
  expect(dto).toMatchObject(expected);
});

test.each([
  ["page", "0"],
  ["limit", "0.5"],
  ["minPrice", "-1"],
  ["maxPrice", "NaN"],
  ["category", {}],
  ["brand", 25],
  ["q", []],
  ["search", false],
  ["providerId", 20],
  ["sort", "random"],
])("rejects invalid %s query input", (field, value) => {
  const errors = validateSync(
    plainToInstance(GearQueryDto, { [field]: value }),
  );
  expect(errors.map(({ property }) => property)).toEqual([field]);
});
