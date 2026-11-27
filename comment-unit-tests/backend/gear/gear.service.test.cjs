/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
const { GearService } = require("../../../backend/src/gear/gear.service");
const {
  gear,
  customer,
  timestamp,
  mockTransactions,
} = require("../../support/backend-fixtures.cjs");

const category = {
  id: gear.categoryId,
  name: "Cameras",
  slug: "cameras",
  createdAt: timestamp,
  updatedAt: timestamp,
};
const uuid = "96e18c02-4fdf-4b71-8bce-6a104d021a04";
const listQuery = { page: 2, limit: 3, skip: 3 };
const draft = {
  categoryId: category.id,
  name: " Canon R6 ",
  description: " A camera ",
  pricePerDay: 2_500_000,
  stock: 2,
};

function setup() {
  const prisma = mockTransactions({
    category: {
      findFirst: jest.fn().mockResolvedValue(category),
      findUnique: jest.fn().mockResolvedValue(category),
    },
    gearItem: {
      count: jest.fn().mockResolvedValue(7),
      findFirst: jest.fn().mockResolvedValue({ ...gear, category }),
      findMany: jest.fn().mockResolvedValue([gear]),
      findUnique: jest.fn(async ({ where }) => (where.id ? gear : null)),
      create: jest.fn(async ({ data }) => ({ ...gear, ...data })),
      update: jest.fn(async ({ data: { category: relation, ...data } }) => ({
        ...gear,
        ...data,
        ...(relation
          ? { category: { ...category, id: relation.connect.id } }
          : {}),
      })),
      delete: jest.fn(),
    },
    review: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          {
            id: "review-1",
            customer,
            customerId: customer.id,
            gearItemId: gear.id,
            rating: 5,
            comment: "Great",
            createdAt: timestamp,
          },
        ]),
    },
    rentalOrderItem: { count: jest.fn().mockResolvedValue(0) },
  });
  return { service: new GearService(prisma), prisma };
}

test.each([
  ["price-asc", [{ pricePerDay: "asc" }]],
  ["price-desc", [{ pricePerDay: "desc" }]],
  ["rating", [{ avgRating: "desc" }, { reviewCount: "desc" }]],
  ["recommended", [{ avgRating: "desc" }, { createdAt: "desc" }]],
  ["newest", [{ createdAt: "desc" }]],
  [undefined, [{ createdAt: "desc" }]],
])(
  "maps sort %s and page metadata to the public query",
  async (sort, orderBy) => {
    const { service, prisma } = setup();
    const result = await service.findPublic({ ...listQuery, sort });
    expect(result.meta).toEqual({ page: 2, limit: 3, total: 7, totalPages: 3 });
    expect(result.data[0].provider).not.toHaveProperty("email");
    expect(prisma.gearItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isActive: true },
        skip: 3,
        take: 3,
        orderBy,
      }),
    );
  },
);

test.each([
  ["minimum zero", { minPrice: 0 }, { gte: 0 }],
  ["maximum only", { maxPrice: 150 }, { lte: 150 }],
  ["closed range", { minPrice: 20, maxPrice: 150 }, { gte: 20, lte: 150 }],
])("uses the %s price filter", async (_, filters, pricePerDay) => {
  const { service, prisma } = setup();
  await service.findPublic({
    ...listQuery,
    ...filters,
    term: "  Canon  ",
    brand: "Canon",
    providerId: "requested-provider",
  });
  const clause = { contains: "Canon", mode: "insensitive" };
  expect(prisma.gearItem.count).toHaveBeenCalledWith({
    where: {
      isActive: true,
      pricePerDay,
      providerId: "requested-provider",
      OR: [{ name: clause }, { brand: clause }, { description: clause }],
      brand: { equals: "Canon", mode: "insensitive" },
    },
  });
});

test.each([
  ["cameras", { slug: "cameras" }],
  [uuid, { OR: [{ id: uuid }, { slug: uuid }] }],
])("resolves the category identifier %s", async (value, where) => {
  const { service, prisma } = setup();
  await service.findPublic({ ...listQuery, category: value });
  expect(prisma.category.findFirst).toHaveBeenCalledWith({
    where,
    select: { id: true },
  });
  expect(prisma.gearItem.count).toHaveBeenCalledWith({
    where: { isActive: true, categoryId: category.id },
  });
});

test("returns an empty page without querying gear for an unknown category", async () => {
  const { service, prisma } = setup();
  prisma.category.findFirst.mockResolvedValue(null);
  await expect(
    service.findPublic({ ...listQuery, category: "unknown" }),
  ).resolves.toEqual({
    data: [],
    meta: { page: 2, limit: 3, total: 0, totalPages: 0 },
  });
  expect(prisma.gearItem.findMany).not.toHaveBeenCalled();
});

test.each([
  [undefined, { providerId: gear.providerId }],
  [false, { providerId: gear.providerId, isActive: true }],
])(
  "constrains a provider list with includeInactive=%s",
  async (includeInactive, where) => {
    const { service, prisma } = setup();
    await service.findForProvider(gear.providerId, {
      ...listQuery,
      includeInactive,
      providerId: "other",
      term: " ",
    });
    expect(prisma.gearItem.count).toHaveBeenCalledWith({ where });
  },
);

test.each([
  [gear.slug, { slug: gear.slug }],
  [uuid, { OR: [{ id: uuid }, { slug: uuid }] }],
])(
  "looks up %s and includes related gear and public reviews",
  async (identifier, where) => {
    const { service, prisma } = setup();
    prisma.gearItem.findMany.mockResolvedValue([{ ...gear, id: "related" }]);
    const result = await service.findOne(identifier);
    expect(result).toMatchObject({
      id: gear.id,
      category: { id: category.id, createdAt: timestamp.toISOString() },
      reviews: [{ gearId: gear.id, customer: { name: customer.name } }],
      related: [{ id: "related" }],
    });
    expect(result.provider).not.toHaveProperty("email");
    expect(prisma.gearItem.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where }),
    );
    expect(prisma.gearItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          categoryId: category.id,
          isActive: true,
          id: { not: gear.id },
        },
        take: 4,
      }),
    );
  },
);

test.each([
  ["missing", null],
  ["archived", { ...gear, isActive: false }],
])("rejects a %s detail before loading relations", async (_, row) => {
  const { service, prisma } = setup();
  prisma.gearItem.findFirst.mockResolvedValue(row);
  await expect(service.findOne(gear.slug)).rejects.toMatchObject({
    status: 404,
  });
  expect(prisma.review.findMany).not.toHaveBeenCalled();
  expect(prisma.gearItem.findMany).not.toHaveBeenCalled();
});

test("creates with defaults and increments a colliding slug twice", async () => {
  const { service, prisma } = setup();
  prisma.gearItem.findUnique
    .mockResolvedValueOnce(gear)
    .mockResolvedValueOnce(gear)
    .mockResolvedValueOnce(null);
  await expect(service.create(gear.providerId, draft)).resolves.toMatchObject({
    slug: "canon-r6-3",
    name: "Canon R6",
  });
  expect(
    prisma.gearItem.findUnique.mock.calls.map(([{ where }]) => where.slug),
  ).toEqual(["canon-r6", "canon-r6-2", "canon-r6-3"]);
  expect(prisma.gearItem.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        description: "A camera",
        brand: null,
        images: [],
        specifications: {},
        stock: 2,
        availableStock: 2,
        isActive: true,
      }),
    }),
  );
});

test("creates with both scalars and empty specifications", async () => {
  const { service, prisma } = setup();
  const dto = {
    ...draft,
    name: " !!! ",
    brand: " Canon ",
    images: ["/camera.jpg"],
    specifications: {
      "  lens ": " Zoom ",
      digits: 0,
      waterproof: false,
      " ": "invalid key",
      empty: " ",
      nested: { a: 1 },
    },
  };
  await expect(service.create(gear.providerId, dto)).resolves.toMatchObject({
    slug: "listing",
    brand: "Canon",
  });
  expect(prisma.gearItem.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        images: ["/camera.jpg"],
        specifications: { lens: "Zoom", digits: "0", waterproof: "false" },
      }),
    }),
  );
});

test("applies only supplied fields and connects the replacement category", async () => {
  const { service, prisma } = setup();
  await service.update(gear.providerId, gear.id, {
    name: " New name ",
    description: " New description ",
    brand: " ",
    images: [],
    pricePerDay: 10,
    categoryId: "other-category",
    specifications: { " weight ": 1 },
  });
  expect(prisma.category.findUnique).toHaveBeenCalledWith({
    where: { id: "other-category" },
    select: { id: true },
  });
  expect(prisma.gearItem.update).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: gear.id },
      data: {
        name: "New name",
        description: "New description",
        brand: null,
        images: [],
        pricePerDay: 10,
        category: { connect: { id: "other-category" } },
        specifications: { weight: "1" },
      },
    }),
  );
});

test.each(["create", "update"])(
  "%s rejects a nonexistent category without writing",
  async (method) => {
    const { service, prisma } = setup();
    prisma.category.findUnique.mockResolvedValue(null);
    const request =
      method === "create"
        ? service.create(gear.providerId, draft)
        : service.update(gear.providerId, gear.id, { categoryId: "missing" });
    await expect(request).rejects.toMatchObject({
      status: 400,
      message: "دسته‌بندی انتخابی وجود ندارد",
    });
    expect(prisma.gearItem.create).not.toHaveBeenCalled();
    expect(prisma.gearItem.update).not.toHaveBeenCalled();
  },
);

describe.each(["update", "remove"])("%s ownership checks", (method) => {
  test.each([
    ["missing", null, 404],
    ["foreign-owned", { ...gear, providerId: "someone-else" }, 403],
  ])("rejects %s gear", async (_, row, status) => {
    const { service, prisma } = setup();
    prisma.gearItem.findUnique.mockResolvedValue(row);
    await expect(
      service[method](gear.providerId, gear.id, {}),
    ).rejects.toMatchObject({ status });
    expect(prisma.gearItem.update).not.toHaveBeenCalled();
    expect(prisma.gearItem.delete).not.toHaveBeenCalled();
  });
});

test.each([
  [true, { isActive: true }],
  [false, { isActive: false }],
  [undefined, {}],
])("admin update honors isActive=%s", async (value, data) => {
  const { service, prisma } = setup();
  await expect(
    service.adminUpdate(gear.id, { isActive: value }),
  ).resolves.toMatchObject({ provider: { email: gear.provider.email } });
  expect(prisma.gearItem.update).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: gear.id }, data }),
  );
});

test("admin update stops if the listing no longer exists", async () => {
  const { service, prisma } = setup();
  prisma.gearItem.findUnique.mockResolvedValue(null);
  await expect(
    service.adminUpdate("missing", { isActive: false }),
  ).rejects.toMatchObject({ status: 404 });
  expect(prisma.gearItem.update).not.toHaveBeenCalled();
});
