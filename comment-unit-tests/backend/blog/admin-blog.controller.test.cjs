/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Jest suite uses CommonJS. */
const { ConflictException, NotFoundException } = require("@nestjs/common");
const {
  AdminBlogController,
} = require("../../../backend/src/blog/admin-blog.controller");

const author = { id: "author-19", role: "ADMIN" };
const body = { title: "Camera guide", content: "Use a tripod." };

test.each([
  ["list", "listAll", [{ page: 1, limit: 10 }], [1, 10], { data: [] }],
  ["list", "listAll", [{ page: 4, limit: 7 }], [4, 7], { data: [body] }],
  ["create", "create", [author, body], [author.id, body], { id: "created" }],
  [
    "update",
    "update",
    ["draft-id", body],
    ["draft-id", body],
    { ...body, id: "draft-id" },
  ],
  [
    "publish",
    "setPublished",
    ["draft-id"],
    ["draft-id", true],
    { isPublished: true },
  ],
  [
    "unpublish",
    "setPublished",
    ["live-id"],
    ["live-id", false],
    { isPublished: false },
  ],
  ["remove", "remove", ["archived-id"], ["archived-id"], null],
])(
  "delegates %s to %s with the correct arguments %#",
  async (method, serviceMethod, args, expected, result) => {
    const service = {
      [serviceMethod]: jest.fn().mockResolvedValueOnce(result),
    };
    const controller = new AdminBlogController(service);
    await expect(controller[method](...args)).resolves.toBe(result);
    expect(service[serviceMethod].mock.calls).toEqual([expected]);
  },
);

test.each([
  ["update", "update", ["missing", body], new NotFoundException()],
  ["publish", "setPublished", ["missing"], new NotFoundException()],
  ["unpublish", "setPublished", ["missing"], new NotFoundException()],
  ["remove", "remove", ["missing"], new NotFoundException()],
  ["create", "create", [author, body], new ConflictException("Duplicate slug")],
])(
  "passes the %s service error to Nest",
  async (method, serviceMethod, args, failure) => {
    const service = {
      [serviceMethod]: jest.fn().mockRejectedValueOnce(failure),
    };
    const controller = new AdminBlogController(service);
    await expect(controller[method](...args)).rejects.toBe(failure);
    expect(service[serviceMethod]).toHaveBeenCalledTimes(1);
  },
);
