/* eslint-disable @typescript-eslint/no-require-imports -- This standalone Jest module uses CommonJS. */
require("reflect-metadata");

const { Logger } = require("@nestjs/common");
const { NestFactory } = require("@nestjs/core");
const { MODULE_METADATA } = require("@nestjs/common/constants");
const { JwtModule } = require("@nestjs/jwt");
const { SwaggerModule } = require("@nestjs/swagger");
const { RegisterDto } = require("../../backend/src/auth/dto/register.dto");
const {
  API_PREFIX,
  ACCESS_COOKIE,
} = require("../../backend/src/common/constants");
const { AppModule } = require("../../backend/src/app.module");

test("registers a global JWT module with the access signing key", async () => {
  const imports = Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule);
  const registration = imports.find((entry) => entry.module === JwtModule);
  expect(registration.global).toBe(true);
  const options = registration.providers.find(
    (provider) => provider.useFactory,
  );
  const config = { get: jest.fn().mockReturnValue("unit-test access key") };
  await expect(Promise.resolve(options.useFactory(config))).resolves.toEqual({
    secret: "unit-test access key",
  });
  expect(config.get).toHaveBeenCalledWith("JWT_ACCESS_SECRET");
});

test("bootstraps an unversioned health route, credentialed CORS, a whitelist pipe and cookie auth docs", async () => {
  const values = {
    CORS_ORIGINS:
      " https://rentals.example.test, , https://admin.example.test ",
    SWAGGER_ENABLED: "true",
    PORT: "8042",
  };
  const app = {
    get: () => ({ get: (key) => values[key] }),
    listen: jest.fn().mockResolvedValue(undefined),
    setGlobalPrefix: jest.fn(),
    use: jest.fn(),
    enableCors: jest.fn(),
    useGlobalPipes: jest.fn(),
  };
  jest.spyOn(NestFactory, "create").mockResolvedValue(app);
  jest.spyOn(Logger.prototype, "log").mockImplementation(() => {});
  const createDocument = jest
    .spyOn(SwaggerModule, "createDocument")
    .mockReturnValue({});
  const setup = jest.spyOn(SwaggerModule, "setup").mockImplementation(() => {});

  require("../../backend/src/main");
  await new Promise((resolve) => setImmediate(resolve));

  expect(API_PREFIX).toBe("api/v1");
  expect(app.setGlobalPrefix).toHaveBeenCalledWith(API_PREFIX, {
    exclude: ["health"],
  });
  expect(app.enableCors).toHaveBeenCalledWith({
    origin: ["https://rentals.example.test", "https://admin.example.test"],
    credentials: true,
  });
  expect(app.use).toHaveBeenCalledWith(expect.any(Function));
  const [[pipe]] = app.useGlobalPipes.mock.calls;
  await expect(
    pipe.transform(
      {
        name: "Test Customer",
        email: "customer@example.test",
        password: "TestPassword7",
        role: "CUSTOMER",
        displayOnly: "extra field",
      },
      { type: "body", metatype: RegisterDto },
    ),
  ).resolves.toEqual({
    name: "Test Customer",
    email: "customer@example.test",
    password: "TestPassword7",
    role: "CUSTOMER",
  });
  expect(createDocument).toHaveBeenCalledWith(
    app,
    expect.objectContaining({
      components: {
        securitySchemes: {
          accessToken: { type: "apiKey", in: "cookie", name: ACCESS_COOKIE },
        },
      },
    }),
  );
  expect(setup).toHaveBeenCalledWith(
    "docs",
    app,
    {},
    { swaggerOptions: { withCredentials: true } },
  );
  expect(app.listen).toHaveBeenCalledWith(8042);
});
