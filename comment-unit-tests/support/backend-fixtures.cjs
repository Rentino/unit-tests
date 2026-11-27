const timestamp = new Date("2026-10-08T12:00:00.000Z");

const customer = {
  id: "customer-1",
  name: "Customer",
  email: "customer@example.test",
  role: "CUSTOMER",
  status: "ACTIVE",
  avatarUrl: null,
  passwordHash: "internal test value",
  createdAt: timestamp,
};

const gear = {
  id: "gear-1",
  providerId: "provider-1",
  categoryId: "category-1",
  name: "Canon R6",
  slug: "canon-r6",
  description: "Test camera",
  brand: null,
  images: ["/canon-r6.jpg"],
  pricePerDay: 2_500_000,
  stock: 5,
  availableStock: 2,
  specifications: { megapixels: 20, waterproof: false, nested: { a: 1 } },
  isActive: true,
  avgRating: 4.5,
  reviewCount: 2,
  createdAt: timestamp,
  updatedAt: timestamp,
  provider: {
    id: "provider-1",
    name: "Provider",
    email: "provider@example.test",
    avatarUrl: null,
  },
};

const order = {
  id: "order-1",
  customerId: customer.id,
  customer,
  status: "PLACED",
  startDate: new Date("2026-10-10T00:00:00.000Z"),
  endDate: new Date("2026-10-12T00:00:00.000Z"),
  totalAmount: 5_000_000,
  createdAt: timestamp,
  updatedAt: timestamp,
  items: [
    {
      id: "item-1",
      rentalOrderId: "order-1",
      gearItemId: gear.id,
      gearItem: gear,
      quantity: 1,
      pricePerDay: gear.pricePerDay,
      subtotal: 5_000_000,
    },
  ],
};

const payment = {
  id: "payment-1",
  rentalOrderId: order.id,
  userId: customer.id,
  transactionId: "SIM-TEST",
  amount: order.totalAmount,
  method: "SIMULATED",
  status: "PENDING",
  paidAt: null,
  createdAt: timestamp,
};

function mockTransactions(prisma) {
  prisma.$transaction = jest.fn((work) =>
    Array.isArray(work) ? Promise.all(work) : work(prisma),
  );
  return prisma;
}

module.exports = {
  customer,
  gear,
  order,
  payment,
  timestamp,
  mockTransactions,
};
