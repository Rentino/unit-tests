/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
const {
  CategoriesService,
} = require("../../../backend/src/categories/categories.service");
const { timestamp } = require("../../support/backend-fixtures.cjs");

const category = {
  id: "cat-1",
  name: "Cameras",
  slug: "cameras",
  createdAt: timestamp,
};

function setup() {
  const prisma = {
    category: {
      findMany: jest.fn().mockResolvedValue([category]),
      findUnique: jest.fn(async ({ where }) =>
        where.id || where.slug === category.slug ? category : null,
      ),
      create: jest.fn(async ({ data }) => ({ ...category, ...data })),
      update: jest.fn(async ({ data }) => ({ ...category, ...data })),
      delete: jest.fn(),
    },
    gearItem: { count: jest.fn().mockResolvedValue(0) },
  };
  return { service: new CategoriesService(prisma), prisma };
}

test.each([
  ["empty", []],
  ["defaults", [category]],
  [
    "explicit values",
    [{ ...category, icon: "camera", description: "Photography" }],
  ],
])(
  "lists categories in creation order with stable optional fields: %s",
  async (_, rows) => {
    const { service, prisma } = setup();
    prisma.category.findMany.mockResolvedValue(rows);
    await expect(service.findAll()).resolves.toEqual(
      rows.map((row) => ({
        ...row,
        createdAt: timestamp.toISOString(),
        icon: row.icon ?? null,
        description: row.description ?? null,
      })),
    );
    expect(prisma.category.findMany).toHaveBeenCalledWith({
      orderBy: { createdAt: "asc" },
    });
  },
);

test.each([
  [
    { name: " ! " },
    { name: "!", slug: "category", icon: null, description: null },
  ],
  [
    {
      name: " Photo ",
      slug: "photo-special",
      icon: "camera",
      description: "Photography",
    },
    {
      name: "Photo",
      slug: "photo-special",
      icon: "camera",
      description: "Photography",
    },
  ],
])(
  "creates with default or explicitly supplied fields %#",
  async (dto, data) => {
    const { service, prisma } = setup();
    await expect(service.create(dto)).resolves.toMatchObject(data);
    expect(prisma.category.create).toHaveBeenCalledWith({ data });
  },
);

test.each([
  [{}, {}],
  [
    { name: " New ", slug: " Cameras ", icon: null, description: "Updated" },
    { name: "New", slug: "cameras", icon: null, description: "Updated" },
  ],
  [{ slug: "!?" }, { slug: "category" }],
])(
  "updates only supplied fields and permits keeping the current slug %#",
  async (dto, data) => {
    const { service, prisma } = setup();
    await expect(service.update(category.id, dto)).resolves.toMatchObject(data);
    expect(prisma.category.update).toHaveBeenCalledWith({
      where: { id: category.id },
      data,
    });
  },
);

test("renaming to another category's slug chooses a free suffix", async () => {
  const { service, prisma } = setup();
  prisma.category.findUnique
    .mockResolvedValueOnce(category)
    .mockResolvedValueOnce({ id: "other" })
    .mockResolvedValueOnce(null);
  await expect(
    service.update(category.id, { slug: "Cinema" }),
  ).resolves.toMatchObject({ slug: "cinema-2" });
  expect(
    prisma.category.findUnique.mock.calls
      .slice(1)
      .map(([{ where }]) => where.slug),
  ).toEqual(["cinema", "cinema-2"]);
});

test.each(["update", "remove"])(
  "%s reports an unknown category before writing",
  async (method) => {
    const { service, prisma } = setup();
    prisma.category.findUnique.mockResolvedValue(null);
    await expect(service[method]("missing", {})).rejects.toMatchObject({
      status: 404,
    });
    expect(prisma.category.update).not.toHaveBeenCalled();
    expect(prisma.category.delete).not.toHaveBeenCalled();
    expect(prisma.gearItem.count).not.toHaveBeenCalled();
  },
);

test.each([1, 10])(
  "blocks deletion while %i listings reference the category",
  async (count) => {
    const { service, prisma } = setup();
    prisma.gearItem.count.mockResolvedValue(count);
    await expect(service.remove(category.id)).rejects.toMatchObject({
      status: 409,
    });
    expect(prisma.gearItem.count).toHaveBeenCalledWith({
      where: { categoryId: category.id },
    });
    expect(prisma.category.delete).not.toHaveBeenCalled();
  },
);

test("deletes an unused category and returns null", async () => {
  const { service, prisma } = setup();
  await expect(service.remove(category.id)).resolves.toBeNull();
  expect(prisma.category.delete).toHaveBeenCalledWith({
    where: { id: category.id },
  });
});
