# Rentino unit test documentation

This guide covers the original **152 standalone cases across 18 suites** in source order. For the current 802 cases, use the [complete source and test reference](code-reference/output/index.html) and [PDF handbook](code-reference/output/pdf/rentino-handbook.pdf). One case records a known failure in new-post publishing.

- [Run the suite](#run-the-suite)
- [Runner and support code](#runner-and-support-code)
- [How to read the test code](#how-to-read-the-test-code)
- [Backend suites](#backend-suites)
- [Frontend suites in Node](#frontend-suites-in-node)
- [Frontend suites in jsdom](#frontend-suites-in-jsdom)
- [Known discrepancies and test boundaries](#known-discrepancies-and-test-boundaries)

## Run the suite

Use Node.js 20.19 or newer. With the root and backend dependencies installed and the backend Prisma client generated, install the test module’s dependencies and run Jest from the repository root.

```sh
npm ci --prefix comment-unit-tests
npm --prefix comment-unit-tests test
```

The module uses the app’s existing React, NestJS, TypeScript, Jest, and Prisma packages. The generated Prisma client supplies enums, error classes, and model exports that some real application modules import, even though the database calls in the tests use fakes.

| Command | What it runs |
| --- | --- |
| `npm --prefix comment-unit-tests test -- --listTests` | Lists every file Jest discovers. |
| `npm --prefix comment-unit-tests test -- --selectProjects node` | Runs the standalone Node suites. |
| `npm --prefix comment-unit-tests test -- --selectProjects browser` | Runs the standalone jsdom suites. |
| `npm --prefix comment-unit-tests test -- --runTestsByPath backend/rentals-and-payments.test.cjs` | Runs one suite. The path is relative to `comment-unit-tests/`. |
| `npm --prefix comment-unit-tests test -- -t "summed overlapping reservations"` | Runs the two booking cases whose displayed names contain this phrase. |

When an assertion fails, start with the test name and the **Expected** and **Received** values. If the matcher is inspecting a mock, look at the call arguments and call count before investigating the returned data. A missed call can mean the application branched early, a form failed validation, or the mock input had the wrong response shape. A failing DOM query gives you the accessible roles or DOM around the missing element. `screen.debug()` can show the current DOM while diagnosing a jsdom case.

## Runner and support code

| File | How it works |
| --- | --- |
| [package.json](package.json) | The private package installs `jsdom@26.1.0` for a simulated DOM and `@testing-library/dom@10.4.1` for queries and events. `npm test` runs the Jest binary in `backend/node_modules` with `jest.config.cjs`. `--runInBand` runs suites serially in the current process. `--no-cache` disables Jest’s cache. |
| [package-lock.json](package-lock.json) | Pins the two DOM dependencies and their resolved dependency tree for `npm ci`. |
| [jest.config.cjs](jest.config.cjs) | The `node` project discovers suites under `backend/`, at the top level of `frontend/`, and under `frontend/node/`. The `browser` project discovers suites under `frontend/browser/` and uses `DomEnvironment`. Both resolve `@/…` to the app’s `src/` and look in the backend’s installed modules for packages such as `@nestjs/common`. `ts-jest` transforms imported `.ts` and `.tsx` application code. `restoreMocks: true` restores spies before the next test. |
| [tsconfig.json](tsconfig.json) | Transpiles source to ES2022 CommonJS, uses React’s automatic JSX runtime, and provides interoperability for default imports from CommonJS. `experimentalDecorators` and `emitDecoratorMetadata` support Nest and DTO decorators. `isolatedModules` allows per-file transpilation in the runner. The test files themselves are `.cjs`. App build and type-check commands are separate. |
| [.gitignore](.gitignore) | Keeps the module’s installed dependencies and coverage output out of Git. |
| [support/dom-environment.cjs](support/dom-environment.cjs) | Extends Jest’s Node environment and creates a jsdom window at `http://localhost/`. It exposes `window` and `document`, supplies DOM-native `Event`, `CustomEvent`, and `EventTarget` so event dispatch uses compatible constructors, and sets `IS_REACT_ACT_ENVIRONMENT` for React. Getters expose window properties that the Jest global lacks, while Node’s existing `fetch` and `Response` remain available. `teardown()` closes the window and calls the parent cleanup. |
| [support/render.cjs](support/render.cjs) | `render(element)` appends a container to the document and creates a real React root with `createRoot`. The function awaits `act` around rendering. A second call in the same test reuses that root, which lets the profile test exercise rerendering and effects. The shared `afterEach` unmounts the root inside `act`, removes the container, and clears both references. |
| [support/native-select.cjs](support/native-select.cjs) | A replacement for the app’s Select module in suites that care about selected values. It renders a controlled HTML `select` and forwards `event.target.value` to `onValueChange`. `SelectItem` becomes an `option`, and the hidden empty option represents no selected value. `SelectContent` flattens children and retains the option components, discarding raw markup such as an empty-results `div`. `SelectTrigger` and `SelectValue` render nothing in these suites. |
| [support/backend-fixtures.cjs](support/backend-fixtures.cjs) | Exports fixed customer, gear, order, and payment objects with linked IDs. The gear costs 2,500,000 Rial per day and has five total units and two available. The order has one item for October 10–12, 2026, and totals 5,000,000 Rial. Its payment starts as `PENDING`. The customer also has a dummy `passwordHash` so public serialization tests can detect accidental inclusion. `mockTransactions(prisma)` attaches a mock `$transaction`. For an array of queries it returns `Promise.all(work)`. For a callback it invokes `work(prisma)` so the service can use the same fake delegates inside the transaction. |

### How to read the test code

The suites generally set up an input and its dependencies, call the application entry point, and verify the result. In the booking test, for example, the setup supplies two overlapping reservations, the action calls `RentalsService.create`, and the assertions inspect both the exception or returned order and the Prisma call that would create it.

| Pattern | Meaning in this suite |
| --- | --- |
| `test(name, fn)` and `test.each(rows)(name, fn)` | `test` registers one case. `test.each` registers one per row and passes the row values to the callback. `%s`, `%d`, and `%j` interpolate strings, numbers, and JSON-like values into case names. Several assertions can belong to the same case. |
| `test.failing(name, fn)` | Jest runs the callback and expects it to fail. If its assertions start passing after the underlying bug is fixed, Jest flags the case so it can be converted to `test`. There is one such case in the forms suite. |
| `jest.fn()` and `jest.spyOn(object, key)` | A mock function records calls and can return controlled data. A spy replaces or observes an existing method, such as `fetch` or `window.confirm`. `mockResolvedValue` and `mockRejectedValue` set Promise outcomes. The `Once` forms consume responses in call order. `mockImplementation` runs the supplied callback, such as a fake Prisma update merging submitted fields into a row. |
| `jest.mock` and `jest.requireActual` | The browser tests register module replacements before requiring the page. A partial mock spreads the real exports, then swaps the API methods. That keeps real exports such as `ApiRequestError` available for `instanceof` checks. The seed test uses `jest.doMock` to provide a fake constructor at test time and `jest.isolateModules` to re-execute a module that runs on import. |
| `mock.calls` and `mock.invocationCallOrder` | `mock.calls` is an array of call-argument arrays. `map(([url]) => url)` extracts request URLs and `toHaveBeenCalledWith` checks that an interaction occurred with the expected arguments. `invocationCallOrder` compares call order across mocks, as in saving a post before requesting publish. |
| `toBe`, `toEqual`, and `toMatchObject` | `toBe` matches primitive values or object identity. `toEqual` compares object or array contents, as in the full API response envelope. `toMatchObject` and `expect.objectContaining` check only the specified fields, useful when a service sends additional valid options. `expect.any(Date)` checks a generated timestamp’s type. |
| `resolves`, `rejects`, and `toThrow` | Awaited Promise matchers check fulfilled values or rejection reasons. An arrow passed to `toThrow` lets Jest catch a synchronous exception like `ForbiddenException`. |
| `beforeEach` and `afterEach` | Suites set defaults or reset mocks for each case. `mockClear` or `clearAllMocks` erases call history while preserving behavior. `mockReset` or `resetAllMocks` also clears the mocked behavior. Spies and clocks are restored separately. |
| `jest.useFakeTimers({ now })` and controlled Promises | A fixed date stabilizes time-sensitive fixtures and chart buckets. `useRealTimers()` restores the clock. A manually resolved Promise lets a test assert the loading phase first. `setImmediate` lets pending asynchronous work advance in tests such as the API refresh, Nest bootstrap, and seed execution. The seed test leaves `setImmediate` real while holding the date fixed. |
| `h(Component, props, children)`, `act`, and DOM queries | `h` abbreviates `React.createElement` so CommonJS tests can build elements without JSX. `screen.getByRole` and `getByLabelText` locate elements by accessibility role or label and fail if the match is missing or ambiguous. `queryBy…` returns `null` for an absent element. `within` scopes a query to a dialog or row. `fireEvent` dispatches clicks, changes, and submits inside `act` so React processes resulting effects and state changes before assertions. |

## Backend suites

### Authentication and cookies — 7 cases

The tests exercise real DTO validation, token signing and verification with test keys, and the Nest controller and service. Prisma token storage and Express response methods are fake. `reflect-metadata` initializes the metadata system used by Nest and decorated DTOs. [auth.test.cjs](backend/auth.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| Public registration (3) | `plainToInstance(RegisterDto, payload)` builds a decorated DTO and `validate` returns property-level errors. A valid name, email, and password are reused. `CUSTOMER` and `PROVIDER` each return no errors. `ADMIN` returns an error on `role`. [Source](backend/auth.test.cjs#L25) |
| Token issue (1) | `TokenService.issueTokens(customer)` signs two real JWTs with distinct test keys. `JwtService.verify` reads the subject, role, and timing claims. The access token lasts 900 seconds and the refresh token lasts 604,800 seconds. The single Prisma `create` call must contain the customer ID, the SHA-256 digest of the raw refresh token, and a Date for expiry. [Source](backend/auth.test.cjs#L41) |
| Token rotation (1) | A small in-memory token-store mock inserts a row, looks it up by hash, and applies updates. After an initial issue, `AuthService.refresh` must mark the old row revoked, produce a different refresh token, and return the exact public user fields, including both avatar keys and an ISO date. A second refresh with the original token must reject with `UnauthorizedException`. [Source](backend/auth.test.cjs#L62) |
| Token revocation (1) | `revoke(undefined)` resolves without a storage call. With a presented token, `updateMany` receives its digest, a filter for `revokedAt: null`, and a Date in the update. The fake delegate rejects with a storage error, and `revoke` still resolves. [Source](backend/auth.test.cjs#L105) |
| Login and logout cookies (1) | `AuthController.login` runs with a production config and fake auth result. It returns `{ user }` and issues two cookies with `httpOnly: true`, `sameSite: "lax"`, `secure: true`, `path: "/"`, and lifetimes of 900,000 and 604,800,000 milliseconds. `logout` passes the presented refresh cookie to the service and clears both cookies on `/`. [Source](backend/auth.test.cjs#L124) |

### Nest application bootstrap — 2 cases

The first case inspects decorator metadata on the real `AppModule`. The second replaces `NestFactory.create` with a fake app and spies on Swagger. Requiring `main.ts` triggers its existing bootstrap entry point. The fake `listen` records the port without opening a socket. [bootstrap.test.cjs](backend/bootstrap.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| JWT registration (1) | `Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule)` yields the module imports. The test finds the `JwtModule` registration, checks `global: true`, calls its provider factory with a fake config, and verifies that the factory reads `JWT_ACCESS_SECRET` and returns it as `secret`. [Source](backend/bootstrap.test.cjs#L16) |
| Global app options (1) | Fake settings provide two origins mixed with spaces and an empty entry, enabled Swagger, and port `8042`. The test checks `api/v1` with `health` excluded, the trimmed CORS origin array with credentials enabled, and registered middleware. It runs the captured real validation pipe on a registration payload and checks that `displayOnly` is stripped. It also verifies the Swagger cookie security scheme, `withCredentials: true`, and the `listen(8042)` call. [Source](backend/bootstrap.test.cjs#L30) |

### Catalog, categories, and serializers — 12 cases

These tests use the actual backend service and serializer methods and the frontend `toGearItem` mapper. Fake Prisma delegates expose queries and changes that would be sent to the database. [catalog.test.cjs](backend/catalog.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| Public gear (1) | `toGearDto` turns the fixture into a public DTO. An exact provider-object assertion checks only ID, name, and avatar. `toGearItem` maps the name, images, and 2,500,000 Rial price, preserves scalar specifications as strings (`20` → `"20"`, `false` → `"false"`), and maps a nested object to an empty value. Stock greater than zero yields `AVAILABLE` and zero yields `RENTED`. [Source](backend/catalog.test.cjs#L27) |
| Admin gear (1) | `findForAdmin` accepts the archived fixture and includes its provider email. The captured admin query has an empty `where` clause. Calling `findPublic` changes the filter to `{ isActive: true }`. [Source](backend/catalog.test.cjs#L44) |
| Stock updates (3) | `GearService.update` reads a listing with stock `5` and availability `2`. The fake update returns the row merged with the submitted changes. Setting stock to `7`, `4`, or `1` must return availability `4`, `1`, or `0`, respectively. The last case checks the zero floor. [Source](backend/catalog.test.cjs#L67) |
| Delete versus archive (2) | `GearService.remove` finds an owned gear item and asks for its rental history count. With `0` references it deletes by ID and returns `{ deleted: true, archived: false }`. With `2` references it updates `isActive` to `false`, skips deletion, and returns `{ deleted: false, archived: true }`. [Source](backend/catalog.test.cjs#L86) |
| Category slug (1) | `CategoriesService.create` receives `"  دوربین  "`. The fake finds collisions at `دوربین` and `دوربین-2`, then returns no match. The test checks the exact lookup sequence through `دوربین-3` and the returned DTO with trimmed name, null optional fields, and ISO `createdAt`. [Source](backend/catalog.test.cjs#L117) |
| Rental and payment aliases (1) | `toRentalOrderDto` returns equivalent `gear` and `gearItem` summaries, plus `gearId`, `name/title`, `images/image`, and date-only boundaries. The embedded payment keeps its fields and serializes `createdAt`. `toPaymentDto` separately verifies ISO `paidAt` for a completed payment. [Source](backend/catalog.test.cjs#L146) |
| Review serialization (1) | `toReviewDto` receives a rating of `5`, a comment, and the full customer fixture. It maps `gearItemId` to `gearId` and returns the customer name and avatar along with the expected public review fields and ISO creation time. [Source](backend/catalog.test.cjs#L171) |
| Cached rating (2) | `ReviewsService.refreshGearRating` requests the average rating and row count for the gear ID and writes both to the listing. A fake average of `4.666` over `3` reviews writes `4.67` and `3`. A null average and zero reviews write `0` for both. [Source](backend/catalog.test.cjs#L192) |

### Common utilities and request handling — 30 cases

`contextFor` supplies the methods the guards, filter, and interceptor call on a Nest execution context. Decorator factories write real metadata onto test controller methods. `Reflector` reads that metadata. For interceptor results, RxJS `of(value)` emits a fake handler result and `lastValueFrom` turns the observable into an awaitable value. [common.test.cjs](backend/common.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| Tehran calendar boundaries (1) | `parseCalendarDate` normalizes UTC instants just before and at Tehran midnight to `2026-10-08T00:00:00.000Z` and `2026-10-09T00:00:00.000Z`. A padded date-only input resolves to the same instant. `toDateOnly` returns `2026-10-09`, `nightsBetween` returns `1`, and malformed input returns `null`. [Source](backend/common.test.cjs#L50) |
| Durations (7) | `parseDuration(input, 17)` converts `15m` → `900`, `7d` → `604800`, `3600s` → `3600`, `12` → `12`, and `2h` → `7200`. Empty input and `1 week` each return the supplied fallback of `17`. [Source](backend/common.test.cjs#L62) |
| Specification values (10) | `jsonValueToString` preserves `"f/1.4"`, converts `0` → `"0"`, `false` → `"false"`, and `12n` → `"12"`. `null`, `undefined`, `{ nested: true }`, `[2]`, a symbol, and a function each return an empty string. [Source](backend/common.test.cjs#L74) |
| Persian slugs (1) | `slugify` normalizes `"  دوربین__Canon -- R6! "` to `دوربین-canon-r6`. Punctuation-only input returns the default `item` and an emoji-only input returns the supplied fallback `gear`. [Source](backend/common.test.cjs#L92) |
| UUID detection (1) | `isUuid` returns `true` for the fixture UUID and `false` for `canon-r6`, `null`, and `undefined`. [Source](backend/common.test.cjs#L98) |
| Retry then succeed (1) | The first fake `$transaction` rejects with a real Prisma `P2034` error. The second calls the action with the test transaction object. `runSerializable` must return `"result"`, use serializable isolation for both attempts, and call the action once with that object. [Source](backend/common.test.cjs#L105) |
| Stop retrying (2) | A persistent `P2034` error is rethrown after three calls. A generic `Error("connection closed")` is propagated after one. `rejects.toBe(error)` checks that each original error survives. [Source](backend/common.test.cjs#L130) |
| Pagination DTO (1) | `plainToInstance` converts string page `"3"` and limit `"100"`, and `skip` is `200` with no validation errors. Page `"0"` and limit `"101"` produce errors on `page` and `limit`. [Source](backend/common.test.cjs#L145) |
| Response envelopes (1) | `TransformInterceptor.intercept` wraps an ordinary object as `{ success: true, message: "OK", data }`. For a `Paginated` instance it preserves the array and `meta` and uses the `ResponseMessage` decorator text `"Listings loaded"`. `RawResponse` leaves the HTML string intact. [Source](backend/common.test.cjs#L178) |
| Nested validation errors (1) | `validationExceptionFactory` takes a tree for `items[0].quantity` with a minimum and integer message. `AllExceptionsFilter.catch` writes status `400`, `success: false`, a joined message, and both original strings under `errors["items.0.quantity"]`. The fake `status` returns itself to support `status(...).json(...)`. [Source](backend/common.test.cjs#L213) |
| Exception logging (1) | For a generic error, `AllExceptionsFilter` passes the request context and stack to `Logger.error` and emits a generic Persian `500` response. For `HttpException("Listing unavailable", 404)` it emits `404` with the supplied public message. [Source](backend/common.test.cjs#L247) |
| Current user (2) | A locally signed test token is supplied through either the access-token cookie or the Bearer header. `JwtAuthGuard.canActivate` returns `true` and attaches the expected principal. The test retrieves `CurrentUser` parameter metadata through `ROUTE_ARGS_METADATA` and invokes the decorator factory to check that it returns that same principal. [Source](backend/common.test.cjs#L275) |
| Role checks (1) | A request with no token rejects with `UnauthorizedException`. A method decorated with `Roles("ADMIN")` accepts `ADMIN` and throws `ForbiddenException` for `CUSTOMER`. An unmarked handler is allowed by `RolesGuard`. [Source](backend/common.test.cjs#L310) |

### Provider dashboard and blog service — 2 cases

This suite calls `DashboardService.forProvider` and `BlogService` methods directly. Fake delegates return chosen sample rows and record the query filters. The dashboard case freezes the clock and restores it in `afterEach`. [dashboard-and-blog.test.cjs](backend/dashboard-and-blog.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| Revenue and in-flight orders (1) | With the date frozen at November 20, 2026, the service queries `PLACED`, `CONFIRMED`, `PAID`, and `PICKED_UP` as active and filters by provider. The chart query counts `PAID`, `PICKED_UP`, and `RETURNED` and starts June 1 UTC. The supplied earned subtotals are `11,000` in May, `200` and `300` in August, and `1,500` in November. Assertions check `13,000` lifetime revenue, `1,500` in 30 days, one pending order, four active rentals, and a rating rounded from `4.567` to `4.57`. The six buckets are labeled `خرداد`, `تیر`, `مرداد`, `شهریور`, `مهر`, `آبان` with totals `0, 0, 500, 0, 0, 1500`. [Source](backend/dashboard-and-blog.test.cjs#L15) |
| Public versus admin posts (1) | `listPublished(2, 3)` sends `isPublished: true`, `skip: 3`, and `take: 3` and returns an empty array from the fake. `findPublishedBySlug("draft")` sends both slug and publication status and throws `NotFoundException` on a null result. `listAll(1, 10)` uses an empty filter. [Source](backend/dashboard-and-blog.test.cjs#L78) |

### Rentals and simulated payments — 20 cases

The suite checks role-based transitions and calls the real `RentalsService`, `PaymentsService`, availability helper, and simulated gateway renderer. The fakes record storage calls and model the inputs returned from a transaction. [rentals-and-payments.test.cjs](backend/rentals-and-payments.test.cjs)

`allowedTransitions` is called for each actor in every row. The test compares the entire returned list so an extra allowed action also fails. [Transition cases](backend/rentals-and-payments.test.cjs#L34)

| Starting status (6 cases) | Customer | Provider | System |
| --- | --- | --- | --- |
| `PLACED` | `CANCELLED` | `CONFIRMED`, `CANCELLED` | `PAID` |
| `CONFIRMED` | `CANCELLED` | `CANCELLED` | `PAID` |
| `PAID` | None | `PICKED_UP` | None |
| `PICKED_UP` | None | `RETURNED` | None |
| `RETURNED` | None | None | None |
| `CANCELLED` | None | None | None |

| Other cases | Code path, inputs, and assertions |
| --- | --- |
| Blocking and reserving status lists (1) | `BLOCKING_STATUSES` includes `PLACED`, `CONFIRMED`, `PAID`, and `PICKED_UP` for dated booking overlap. `RESERVING_STATUSES` includes only `CONFIRMED`, `PAID`, and `PICKED_UP` for displayed availability. [Source](backend/rentals-and-payments.test.cjs#L50) |
| Availability (3) | `recomputeAvailability` is called with a missing ID and a duplicate valid ID, then called again with the valid ID. For a stock of five, aggregate quantities of `3`, `null`, and `6` produce `2`, `5`, and `0` available. Each case checks that the aggregate sums the reserving statuses and that only two identical writes occur across the two calls. [Source](backend/rentals-and-payments.test.cjs#L60) |
| Overlapping reservations (2) | The fake returns existing overlapping quantities of `1` and `3` against stock of `5`. Booking one more unit from October 10 to 12 succeeds with a two-day subtotal and total of `5,000,000` Rial. Booking two rejects with `ConflictException` before a create. Both check the filters `existing start < requested end` and `existing end > requested start`, which permit adjacent exclusive-end intervals. [Source](backend/rentals-and-payments.test.cjs#L97) |
| Zero-day rental (1) | Passing October 10 as both dates, using `gearId` in the item payload, yields `BadRequestException` before `$transaction` is called. [Source](backend/rentals-and-payments.test.cjs#L155) |
| Provider ownership (1) | An order contains items from two providers. `listForProvider` asks for orders with at least one item owned by the caller and returns the mixed order. `updateStatusByProvider` requires full ownership, rejects with `ForbiddenException`, and leaves the update mock unused. [Source](backend/rentals-and-payments.test.cjs#L167) |
| Customer cancellation (1) | `cancelByCustomer` reads a confirmed order scoped by both order and customer IDs. It returns `CANCELLED` and writes availability `5` when the fake aggregate shows no remaining reservations. [Source](backend/rentals-and-payments.test.cjs#L200) |
| Start payment (2) | `createPayment` uses `payment.create` with no previous payment and `payment.update` when retrying a failed payment. Each case checks that only the intended operation runs with `PENDING`, `SIMULATED`, the order total, and a `SIM-` hexadecimal transaction ID. The result includes the pending payment, null `paidAt`, and the API’s versioned `/payments/simulate/{id}` URL. [Source](backend/rentals-and-payments.test.cjs#L228) |
| Complete payment (1) | `complete` receives a pending payment and placed order. It returns the order ID and requests a `COMPLETED` payment update with a date, a `PAID` order update, and an availability update to four units after one reservation. [Source](backend/rentals-and-payments.test.cjs#L278) |
| Cancel payment (1) | `cancel` returns the order ID and sets the pending payment to `FAILED`. The order update mock must be unused. [Source](backend/rentals-and-payments.test.cjs#L313) |
| Gateway HTML (1) | `renderSimulatedGateway` receives a pending payment for `250,000` Toman. The test checks the Persian simulation label and amount, extracts `POST` form actions with `matchAll`, and verifies the versioned same-origin complete and cancel paths. For a completed payment the HTML omits the complete action. [Source](backend/rentals-and-payments.test.cjs#L334) |

### Demo seed — 1 case

`table(name)` holds rows in a `Map` keyed by serialized Prisma `where` conditions. Its fake `upsert` merges the update into an existing row or inserts a new row, while `update` locates a row by ID. `fakePrisma()` provides eight delegates and computes review rating averages and counts for the seed’s `groupBy` call. `jest.doMock` replaces the Prisma constructor and bcrypt hashing, so the real seed code operates on those in-memory rows. The real Prisma enum exports remain available. [seed.test.cjs](backend/seed.test.cjs)

The test freezes the date at `2026-10-08T20:45:00Z`. Each isolated import of `seed.ts` runs the script again against the same fake database. After yielding to `setImmediate`, the test checks identical reported counts on both runs, two disconnects, and two hash calls. It then verifies the resulting data. [Test case](backend/seed.test.cjs#L65)

- There is one admin, two customers, and two providers, and all accounts receive the stubbed password digest.
- The old slugs `peugeot-206-tip2` and `mountain-bike-29` still identify the listings that have the newer Peugeot 207 and Scott bike photos. Every listed image path resolves under `public/`.
- At least one order starts on October 10 at UTC midnight. Every item has positive duration, both date boundaries are at UTC midnight, and duration times unit price and quantity equals the integer Rial subtotal and order total. For each listing, adjacent intervals may meet at the exclusive boundary, but their dates must never overlap.
- Each simulated payment equals its order total. Availability equals stock minus quantities in the reserving states. Each listing’s cached review count and two-decimal average match the fake review rows.

## Frontend suites in Node

### API requests and session refresh — 4 cases

This suite calls the real `api` methods and replaces `globalThis.fetch`. The real Node `Response` class supplies status, headers, and JSON parsing, so the client’s normal error handling still runs. The `base` constant matches the configured public API URL or the default local base. `unauthorized()` makes a fresh `401` response containing `"Session expired"`. [api.test.cjs](frontend/api.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| Retry a request after refresh (1) | `api.post("/rentals", { gearItemId: "gear-1" })` gets `401`, the refresh gets `204`, and the retried POST gets a success envelope. The test checks the returned JSON, the exact URL order (rentals, refresh, rentals), and identical options on the original and retry. It also checks the serialized JSON body and `credentials: "include"` on the POST and the refresh. [Source](frontend/api.test.cjs#L8) |
| Share a pending refresh (1) | `api.get("/users/me")` and `api.get("/rentals")` both get `401`. The refresh mock returns a Promise the test keeps pending while both requests reach the refresh path. After `setImmediate`, the test releases the Promise with `204`. Both requests eventually return success, and only one fetch URL ends in `/auth/refresh`. This exercises the API client’s shared refresh Promise within a module instance. [Source](frontend/api.test.cjs#L36) |
| Failed refresh (1) | Two queued `401` responses represent the request and the refresh. The caller receives an `ApiRequestError` with `status: 401` and `"Session expired"` after exactly two calls. [Source](frontend/api.test.cjs#L60) |
| Field validation (1) | A `400` response contains `errors["items.0.quantity"]`. A rental POST with quantity `0` must reject with a real `ApiRequestError` that retains the status, field-error object, and human-readable message. Throwing a sentinel on unexpected success ensures the test checks that rejection happened. [Source](frontend/api.test.cjs#L74) |

### Demo content and Persian chip styling — 2 cases

The date case re-imports the fixtures in a fresh module instance after setting the fake clock. That order matters because `content.ts` computes its relative dates at module load. The CSS case reads the real stylesheet and uses a PostCSS syntax tree to inspect the declarations by name. [demo-and-styles.test.cjs](frontend/demo-and-styles.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| UTC demo date and display money (1) | At `2026-10-08T20:45:00Z`, the first demo order starts October 10 and ends October 13, and its matching payment is dated October 7. The test matches the fixture payment by order ID, checks that its Rial amount equals the order total, and verifies `formatToman` renders `۳٬۶۰۰٬۰۰۰ تومان` using a nonbreaking space. [Source](frontend/demo-and-styles.test.cjs#L11) |
| Chip styling (1) | PostCSS collects the properties of `.exif-chip` from `src/app/globals.css` into a `Map`. The expected font is `var(--font-sans)`. An omitted or `none` text transform and omitted, `normal`, or zero letter spacing are accepted. This guards the source rule that preserves Persian casing and spacing. [Source](frontend/demo-and-styles.test.cjs#L25) |

### Persian formatting, labels, and icons — 16 cases

These tests call the production formatting functions and check the real label and icon maps. Date-only inputs, explicit reference instants, and expected Persian strings make differences such as separators, word order, and nonbreaking spaces observable. [format.test.cjs](frontend/format.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| Extract digits (3) | `parseDigits` turns `۰۹۱۲-٣٤٥ ۶۷۸۹` into `09123456789`, `۲٬۵۰۰،۰۰۰ ریال` into `2500000`, and `No digits` into an empty string. These inputs cover Persian, Arabic, and ASCII text around digits. [Source](frontend/format.test.cjs#L25) |
| Convert digit scripts (1) | `toEnDigits("مدل A-٢۵")` produces `مدل A-25`. `toFaDigits("مدل A-25")` produces `مدل A-۲۵` while preserving the surrounding characters. [Source](frontend/format.test.cjs#L33) |
| Normalize Persian search text (1) | `normalizeFa("  كِتاب‌ي  مدل ٢۵  PRO ")` produces `کتاب ی مدل 25 pro`. The assertion covers Arabic forms of letters, a diacritic, a zero-width non-joiner converted to a space, mixed digit scripts, excess spaces, and Latin case. [Source](frontend/format.test.cjs#L38) |
| Toman and day units (1) | `formatToman(2_500_000)` yields `۲۵۰٬۰۰۰ تومان`, `formatToman(15, false)` rounds and displays `۲` without a unit, and `formatDays(3)` yields `۳ روز`. The unit separators in the two full strings are `\u00a0`. [Source](frontend/format.test.cjs#L42) |
| Calendar day and weekday (1) | `formatJalali("2026-10-08")` equals the result for a Date at UTC midnight. `formatJalaliWeekday` must produce `پنجشنبه، ۱۶ مهر ۱۴۰۵`, and the older `formatDate` helper must return the same result as `formatJalali`. [Source](frontend/format.test.cjs#L48) |
| Date ranges (1) | October 8–10 becomes `۱۶ تا ۱۸ مهر ۱۴۰۵`, October 8–November 8 becomes `۱۶ مهر ۱۴۰۵ تا ۱۷ آبان ۱۴۰۵`, and October 8 to itself becomes `۱۶ مهر ۱۴۰۵`. These assertions share one Jest case. [Source](frontend/format.test.cjs#L57) |
| Relative dates (3) | With the reference clock at `2026-10-08T12:00:00Z`, `formatRelative` checks October 8 at 09:00 → `۳ ساعت پیش`, October 7 at noon → `دیروز`, and October 10 at noon → `پس‌فردا`. [Source](frontend/format.test.cjs#L67) |
| Category icons (1) | Every bundled category’s icon key matches lowercase Latin letters and hyphens and resolves to an entry in `categoryIconMap`. The five legacy keys `aperture`, `lightbulb`, `mic`, `plane`, and `speaker` must refer to their corresponding Lucide exports. [Source](frontend/format.test.cjs#L75) |
| Status and role labels (4) | Each case sorts the map’s keys and compares them with the supported set, then checks every label for an Arabic-script character. The sets cover roles `ADMIN/CUSTOMER/PROVIDER`, availability `AVAILABLE/MAINTENANCE/RENTED`, rental status `CANCELLED/CONFIRMED/PAID/PICKED_UP/PLACED/RETURNED`, and payment status `COMPLETED/FAILED/PENDING`. [Source](frontend/format.test.cjs#L89) |

### Server page data and fallback rendering — 5 cases

The tests invoke the async Next.js page function directly, then pass its returned React tree to `renderToStaticMarkup`. The navbar, footer, and rental card are stubbed to keep the assertions on page content. `params(slug)` supplies a Promise because the route expects async parameters. `envelope(data)` creates real JSON responses for the fake fetch, and a `notFound` stub throws `NEXT_NOT_FOUND` so the fallback branch can be asserted. Gear test payloads pass through `toGearDto` to match the backend’s real shape. [server-pages.test.cjs](frontend/server-pages.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| Homepage with data (1) | Queued responses contain a test listing, category, and published post. The exact fetch paths are `/gear?page=1&limit=6`, `/categories`, and `/blog?page=1&limit=3` under the API base. Each request passes `next.revalidate: 60`. Static markup must contain all three supplied names. [Source](frontend/server-pages.test.cjs#L34) |
| Homepage while offline (1) | Fetch rejects. The page’s markup still includes the first bundled gear title, category name, and blog href. [Source](frontend/server-pages.test.cjs#L67) |
| Blog index and detail fallback (1) | Fetch responds with `503`. The index links to the bundled article and its slug route renders the bundled title. An unknown slug invokes the stubbed Next `notFound`. [Source](frontend/server-pages.test.cjs#L75) |
| Gear detail fallback (1) | Fetch rejects. A known demo slug renders its bundled title. An unknown listing slug triggers `notFound`. [Source](frontend/server-pages.test.cjs#L90) |
| Gear detail precedence (1) | The list and detail endpoints return a real-shaped DTO with a demo slug and a distinct live title. The markup must contain the live title. Request order is `/gear?limit=100` followed by `/gear/gear-1`. [Source](frontend/server-pages.test.cjs#L101) |

## Frontend suites in jsdom

### Auth provider and loading button — 6 cases

The suite renders real React state and effects. A small `Member` test component calls `useAuth()` and captures the returned actions. Its status paragraph exposes loading, signed-out, and signed-in states to DOM queries. `renderProvider` mounts it under the real `AuthProvider`. The mock supplies `api.get`, `api.post`, and toast functions. [auth-and-button.test.cjs](frontend/browser/auth-and-button.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| Session hydration (1) | A pending `GET /auth/me` Promise keeps the status at `Loading`. Resolving it with `{ data: user }` inside `act` changes the DOM to the test member’s name. The test checks the exact requested path. [Source](frontend/browser/auth-and-button.test.cjs#L46) |
| Demo provider login (1) | A failing auth lookup initially renders `Signed out`. `demoLogin("PROVIDER")` changes the context to `demo-provider` and renders `تأمین‌کننده نمونه`. The POST mock is untouched. [Source](frontend/browser/auth-and-button.test.cjs#L60) |
| Login and registration payloads (1) | `login` sends the credentials to `/auth/login` with `auth: false` and returns and stores the user from `data.user`. `register` then takes the same credentials plus name, role, and confirmation. Its POST to `/auth/register` includes name and role and excludes `confirmPassword`. [Source](frontend/browser/auth-and-button.test.cjs#L70) |
| Logout error (1) | The provider has a signed-in user. A rejected `POST /auth/logout` still changes the DOM to `Signed out` and calls the error toast. `console.error` is stubbed for that case. [Source](frontend/browser/auth-and-button.test.cjs#L98) |
| Google credential exchange (1) | `googleLogin` receives a fake ID token. A fetch spy returns a JSON response and verifies a POST to `/auth/google` with `credentials: "include"` and a serialized `idToken` field. The returned user becomes the current session. [Source](frontend/browser/auth-and-button.test.cjs#L108) |
| Loading button and Radix Slot (1) | The real `Button` renders a disabled native button with an SVG spinner when loading. A second loading instance with `asChild` renders the supplied link to `/gear` with no SVG added, preserving Radix Slot’s single-child contract. [Source](frontend/browser/auth-and-button.test.cjs#L125) |

### Admin categories — 8 cases

The tests mount the real `AdminCategoriesPage` and use the actual dialog DOM. Fake API methods and toast functions capture calls. `submitCategory(name)` scopes the queries with `within(dialog)`, changes the named input, and submits its associated form inside `act`. The local `envelope` helper builds the usual `{ success, message, data }` response. [categories.test.cjs](frontend/browser/categories.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| List response shapes (2) | A direct `[category]` array and `{ success: true, message: "OK", data: [category] }` both render the `Cameras` category. [Source](frontend/browser/categories.test.cjs#L38) |
| Offline categories (1) | A rejected GET falls back to the first bundled category, verified by its displayed name. [Source](frontend/browser/categories.test.cjs#L47) |
| Edit response shapes (2) | Clicking edit prefills the current name. Submitting `"  New Name  "` sends `PUT /categories/cat-1` with the trimmed name. An enveloped updated category renders `Server Canonical Name` and an empty object falls back to `New Name`. Each case checks that the dialog closes. [Source](frontend/browser/categories.test.cjs#L53) |
| Create response shapes (2) | Clicking add opens an empty input. Submitting `Bikes` sends `POST /categories` and the resulting name appears. With an enveloped category the only GET is initial loading. With missing `data` in the response the component issues a second GET and displays the returned category from that reload. [Source](frontend/browser/categories.test.cjs#L75) |
| Confirm deletion (1) | `window.confirm` returns `false` for the first click and `true` for the second. The first click sends no DELETE. The second calls `DELETE /categories/cat-1` and removes the category from the DOM. [Source](frontend/browser/categories.test.cjs#L99) |

### Customer checkout — 7 cases

`renderPayPage(id)` renders the real page in a React `Suspense` boundary with a Promise for its route parameters. `selectAndPay()` finds the pay button by its Persian label and price, checks that it starts disabled, selects the displayed payment option, checks that the button is enabled, and clicks it. The destination is a local hash so jsdom can record navigation without requesting another document. [checkout.test.cjs](frontend/browser/checkout.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| Rental response shapes (3) | The request must be `GET /rentals`. The page finds `order-1` and displays `Test Camera` from a direct `[order]` array, a `{ success: true, data: [order] }` envelope, or a nested `{ data: { data: [order] } }` shape. [Source](frontend/browser/checkout.test.cjs#L44) |
| Demo checkout (1) | A rejected rental request with a route ID matching bundled data displays that demo order’s gear title. [Source](frontend/browser/checkout.test.cjs#L55) |
| Payment redirect shapes (2) | After selection, both a direct `{ payment, redirectUrl }` response and an enveloped response send `POST /payments/create` with the order ID and `method: "ZARINPAL"`. The page applies `#mock-checkout` to `window.location.hash` and the error toast stays unused. [Source](frontend/browser/checkout.test.cjs#L72) |
| Missing redirect (1) | A successful response with payment data and no `redirectUrl` produces a Persian error toast containing `آدرس بازگشت پرداخت` and leaves the hash empty. [Source](frontend/browser/checkout.test.cjs#L97) |

### Dashboard pages — 10 cases

The suite uses real page components and fake API methods. The chart stub leaves the relevant children reachable and exposes the fill and legend style passed by the page. `expectStat(label, value)` reads the element immediately after a statistic label. The assertions target dashboard data and chart configuration. [dashboards.test.cjs](frontend/browser/dashboards.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| Loaded admin dashboard (1) | A `GET /admin/dashboard` envelope provides `24` users, `2,500,000` Rial, and two paid orders. The dashboard shows the Persian user count and formatted Toman amount. The chart stub exposes `direction: "rtl"` on the legend and `var(--primary)` as the color sent for the cell. [Source](frontend/browser/dashboards.test.cjs#L64) |
| Offline admin totals (1) | A rejected fetch makes the admin overview show user and rental counts calculated from the demo arrays. [Source](frontend/browser/dashboards.test.cjs#L81) |
| Demo route data (6) | Six rows run the same rejected-fetch setup against separate component-and-text pairs. The provider overview, customer overview rentals, customer orders, and admin rentals each must show the first demo gear title. The customer overview payments case checks the first demo transaction ID. The admin users case checks the first demo user’s name. [Source](frontend/browser/dashboards.test.cjs#L88) |
| Pending and empty admin blog (1) | While the GET Promise is pending, the heading renders and the empty message stays absent. Resolving with `{ success: true, data: [] }` displays `هنوز نوشته‌ای وجود ندارد`. This exercises the transition between loading and an empty list. [Source](frontend/browser/dashboards.test.cjs#L108) |
| Admin gear visibility and paging (1) | The first API response contains a visible listing and pagination for two pages. Clicking hide sends `PATCH /admin/gear/gear-1` with `isActive: false` and makes the show action available. Clicking next fetches page `2` with limit `10`. The DOM replaces `First Page Gear` with `Second Page Gear`. [Source](frontend/browser/dashboards.test.cjs#L122) |

### Blog, gear, and profile forms — 6 cases

The real forms render with test doubles for the Next router, API, auth hook, toast functions, and Select. Default category responses return the app’s own category fixtures. `clickButton(name)` looks up a labeled button and dispatches a click in `act`. These tests assert the form state, its submitted payload, and relevant navigation requests. [forms.test.cjs](frontend/browser/forms.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| Edited draft (1) | `BlogForm` loads existing post `post-1` and selects a category returned by `GET /categories` with `auth: false`. Save Draft sends `PUT /admin/blog/post-1` with the expected title and category, leaves the publish PATCH unused, and calls `router.push("/dashboard/admin/blog")`. [Source](frontend/browser/forms.test.cjs#L47) |
| Publish an existing post (1) | Clicking Publish updates `post-1` with its content and requests `PATCH /admin/blog/post-1/publish`. Comparing `mock.invocationCallOrder` confirms that the update call comes first. [Source](frontend/browser/forms.test.cjs#L62) |
| Publish a new post (1, expected failure) | The test fills the title, excerpt, content, and category and clicks Publish. The POST succeeds with `{ success: true, data: { id: "new-post" } }`. The desired next call is `PATCH /admin/blog/new-post/publish`. The current form reads a top-level ID and sends `/admin/blog/undefined/publish`, so the final assertion fails as expected. [Source](frontend/browser/forms.test.cjs#L75) |
| Gear category selection (1) | `GearForm` mounts with the first demo listing. The category endpoint receives `auth: false`, the returned options include the listing’s category ID, that ID remains selected, and the title field contains the listing title. [Source](frontend/browser/forms.test.cjs#L103) |
| Edit listing images and specifications (1) | The form starts with an original image and a padded specification value. The case adds a second image, sets its URL, and finds the original row’s delete button through `within(original.parentElement)`. After removing the original it saves the form. `PUT /provider/gear/{id}` must contain the remaining image URL, name, category ID, day price, and trimmed `"Gear type": "Manual"`. The router is asked to open `/dashboard/provider/gear`. [Source](frontend/browser/forms.test.cjs#L114) |
| Profile synchronization (1) | With `useAuth` reporting loading and no user, the name input is absent. Rerendering the same component with a user fills name and avatar. Rerendering with another user refreshes the name and clears the field because that user has no avatar. [Source](frontend/browser/forms.test.cjs#L148) |

### Public gear listing — 3 cases

`GearListingPage` gets seven fixture listings with alternating cameras and bikes, incrementing Rial prices, one distinctive Nikon brand, and one distinctive description. The fake API chooses the category array or gear array based on the requested path. A stub `GearCard` renders each title in an article so `listingNames()` can read the result order, and the native Select replacement lets tests change actual control values. [gear-listing.test.cjs](frontend/browser/gear-listing.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| Initial fetch, paging, and search (1) | The two requests are `/gear?limit=100` and `/categories`. The first six articles render initially, and Next shows only `Listing 6`. Searching `" nIkOn "` from that page finds `Listing 4` after resetting the page. Searching `special` finds `Listing 3` through its description. [Source](frontend/browser/gear-listing.test.cjs#L52) |
| Filter and sort controls (1) | Selecting cameras yields listings `0, 2, 4, 6`. A range of `0–3,000,000` Rial retains `0, 2`, and descending price orders them `2, 0`. An unmatched search shows zero articles. Clearing filters restores the first six items and control values `all`, `all`, and `recommended`. [Source](frontend/browser/gear-listing.test.cjs#L74) |
| Offline fallback (1) | A rejected API call causes the page to show the first six titles from the bundled gear fixtures. [Source](frontend/browser/gear-listing.test.cjs#L111) |

### Provider order and customer payment response shapes — 11 cases

The mock serves one provider order with two forms of gear summary and one completed simulated payment. The actual pages interpret the response fields and render rows, so the test catches a response that resolves successfully but displays no data. [order-response.test.cjs](frontend/browser/order-response.test.cjs)

| Cases | Code path, inputs, and assertions |
| --- | --- |
| Provider order shapes (6) | The same order arrives as `[order]`, `{ success: true, data: [order] }`, `{ success: true, data: { orders: [order] } }`, `{ success: true, data: { rentals: [order] } }`, `{ orders: [order] }`, or `{ rentals: [order] }`. Every run checks the `/provider/orders` call, the customer name, and `Canon Camera, Tripod` assembled from `gearItem.name` and `gear.title`. [Source](frontend/browser/order-response.test.cjs#L42) |
| Explicit gear title (1) | Adding `gearTitle: "Camera package"` makes that title appear in place of the concatenated item names. [Source](frontend/browser/order-response.test.cjs#L57) |
| Customer payment shapes (3) | The same payment arrives as `[payment]`, an envelope with `data: [payment]` and `meta.total: 1`, or an envelope whose nested `data` contains both the payment array and metadata. Each verifies `GET /payments`, transaction `TEST-TXN-001`, and display of `۵۰۰٬۰۰۰ تومان` for `5,000,000` Rial. [Source](frontend/browser/order-response.test.cjs#L64) |
| Offline payment history (1) | A rejected payment request renders the first bundled payment’s transaction ID. [Source](frontend/browser/order-response.test.cjs#L79) |

## Known discrepancies and test boundaries

- The new-post publishing assertion describes the desired request and runs under `test.failing`. Jest counts the case as passed while the callback fails. A passing suite therefore includes the known publish failure. The test points to the ID extraction in `BlogForm.persist`, while the request fixture follows the standard API envelope. [Regression case](frontend/browser/forms.test.cjs#L75) · [Application code](../src/components/dashboard/BlogForm.tsx)
- The relative-date comment gives `۲ روز دیگر` for two days in the future. The tested Node.js runtime formats it as `پس‌فردا` with `Intl.RelativeTimeFormat` and `numeric: "auto"`. [Relative-date case](frontend/format.test.cjs#L67) · [Formatter](../src/lib/format.ts)
- The checkout comment refers to Stripe. The tests exercise the client’s use of the API-supplied redirect and the backend’s local simulated gateway. [Checkout case](frontend/browser/checkout.test.cjs#L72) · [Simulated gateway test](backend/rentals-and-payments.test.cjs#L334)
- The backend fakes verify Prisma queries, writes, and retry decisions in JavaScript. PostgreSQL constraints, actual concurrent transactions, and network transport are outside this environment. The seed test checks behavior against its Map-backed tables.
- The frontend suites verify emitted markup, DOM state, event-driven behavior, and options passed to Next or chart components. A real Next server, browser layout and rendering, cross-document navigation, and third-party login or payment services are outside this environment.
