/* eslint-disable @typescript-eslint/no-require-imports -- Jest suite uses CommonJS. */
const { BlogService } = require("../../../backend/src/blog/blog.service");
const {
  customer,
  timestamp,
  mockTransactions,
} = require("../../support/backend-fixtures.cjs");

const publishedAt = new Date("2026-10-09T00:00:00Z");
const draft = {
  id: "draft",
  authorId: customer.id,
  title: "Title",
  slug: "title",
  excerpt: "Excerpt",
  content: "Body",
  coverImage: null,
  category: "",
  isPublished: false,
  publishedAt: null,
  createdAt: timestamp,
  updatedAt: timestamp,
};

function setup() {
  const prisma = mockTransactions({
    blogPost: {
      findFirst: jest.fn().mockResolvedValue(draft),
      findUnique: jest.fn(async ({ where }) => (where.id ? draft : null)),
      create: jest.fn(async ({ data }) => ({ ...draft, ...data })),
      update: jest.fn(async ({ data }) => ({ ...draft, ...data })),
      delete: jest.fn(),
      count: jest.fn().mockResolvedValue(3),
      findMany: jest.fn().mockResolvedValue([draft]),
    },
  });
  return { service: new BlogService(prisma), prisma };
}

test.each([
  ["defaults", {}, { coverImage: null, category: "" }],
  [
    "optional fields",
    { coverImage: "https://example.test/image.jpg", category: "News" },
    { coverImage: "https://example.test/image.jpg", category: "News" },
  ],
])(
  "create uses %s and advances past a slug collision",
  async (_, options, properties) => {
    const { service, prisma } = setup();
    prisma.blogPost.findUnique
      .mockResolvedValueOnce(draft)
      .mockResolvedValueOnce(null);
    const dto = {
      title: "  Title  ",
      excerpt: " Intro ",
      content: " Body ",
      ...options,
    };
    await expect(service.create(customer.id, dto)).resolves.toMatchObject({
      slug: "title-2",
      title: "Title",
      excerpt: "Intro",
      content: " Body ",
      publishedAt: null,
      date: timestamp.toISOString(),
      ...properties,
    });
    expect(
      prisma.blogPost.findUnique.mock.calls.map(([{ where }]) => where.slug),
    ).toEqual(["title", "title-2"]);
    expect(prisma.blogPost.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ authorId: customer.id, ...properties }),
      }),
    );
  },
);

test.each([
  [{}, {}],
  [
    {
      title: " New ",
      excerpt: " Lead ",
      content: "Body",
      coverImage: "",
      category: "News",
    },
    {
      title: "New",
      excerpt: "Lead",
      content: "Body",
      coverImage: null,
      category: "News",
    },
  ],
  [
    { coverImage: "https://example.test/photo.jpg" },
    { coverImage: "https://example.test/photo.jpg" },
  ],
])(
  "update keeps omitted fields and normalizes supplied fields %#",
  async (dto, data) => {
    const { service, prisma } = setup();
    await expect(service.update(draft.id, dto)).resolves.toMatchObject({
      id: draft.id,
      ...data,
    });
    expect(prisma.blogPost.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: draft.id }, data }),
    );
  },
);

test.each([
  ["first publication", null, true, expect.any(Date)],
  ["republishing", publishedAt, true, publishedAt],
  ["unpublishing", publishedAt, false, null],
])(
  "%s applies the correct publication timestamp",
  async (_, oldDate, isPublished, expectedDate) => {
    const { service, prisma } = setup();
    prisma.blogPost.findUnique.mockResolvedValue({
      ...draft,
      publishedAt: oldDate,
    });
    const result = await service.setPublished(draft.id, isPublished);
    expect(prisma.blogPost.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { isPublished, publishedAt: expectedDate },
      }),
    );
    expect(result).toMatchObject(
      isPublished
        ? { isPublished: true, publishedAt: expect.any(String) }
        : {
            isPublished: false,
            publishedAt: null,
            date: timestamp.toISOString(),
          },
    );
  },
);

test.each(["update", "setPublished", "remove"])(
  "%s returns 404 for a nonexistent post without writing",
  async (method) => {
    const { service, prisma } = setup();
    prisma.blogPost.findUnique.mockResolvedValue(null);
    const arg = method === "setPublished" ? true : {};
    await expect(service[method]("missing", arg)).rejects.toMatchObject({
      status: 404,
    });
    expect(prisma.blogPost.update).not.toHaveBeenCalled();
    expect(prisma.blogPost.delete).not.toHaveBeenCalled();
  },
);

test("remove deletes the requested record and returns null", async () => {
  const { service, prisma } = setup();
  await expect(service.remove(draft.id)).resolves.toBeNull();
  expect(prisma.blogPost.delete).toHaveBeenCalledWith({
    where: { id: draft.id },
  });
});

test.each([
  [
    {
      ...draft,
      isPublished: true,
      publishedAt,
      author: { ...customer, avatarUrl: "/avatar.jpg" },
    },
    "/avatar.jpg",
  ],
  [{ ...draft, isPublished: true, publishedAt, author: customer }, null],
])(
  "public detail selects published content and maps the author avatar %#",
  async (row, avatar) => {
    const { service, prisma } = setup();
    prisma.blogPost.findFirst.mockResolvedValue(row);
    const result = await service.findPublishedBySlug(draft.slug);
    expect(result).toMatchObject({
      date: publishedAt.toISOString(),
      publishedAt: publishedAt.toISOString(),
      author: { id: customer.id, name: customer.name, avatar },
    });
    expect(result.author).not.toHaveProperty("email");
    expect(prisma.blogPost.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { slug: draft.slug, isPublished: true },
      }),
    );
  },
);

test.each([
  ["listAll", {}],
  ["listPublished", { isPublished: true }],
])("%s paginates serialized posts", async (method, where) => {
  const { service, prisma } = setup();
  await expect(service[method](2, 2)).resolves.toMatchObject({
    data: [{ id: draft.id, date: timestamp.toISOString() }],
    meta: { page: 2, limit: 2, total: 3, totalPages: 2 },
  });
  expect(prisma.blogPost.findMany).toHaveBeenCalledWith(
    expect.objectContaining({ where, skip: 2, take: 2 }),
  );
});
