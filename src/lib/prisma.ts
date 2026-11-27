import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prismaClient: ReturnType<typeof createPrismaClient> | undefined;
};

function createPrismaClient() {
  const baseClient = new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

  return baseClient.$extends({
    result: {
      user: {
        _id: {
          needs: { id: true },
          compute(u: { id: string }) {
            return u.id;
          },
        },
      },
      product: {
        _id: {
          needs: { id: true },
          compute(p: { id: string }) {
            return p.id;
          },
        },
      },
      order: {
        _id: {
          needs: { id: true },
          compute(o: { id: string }) {
            return o.id;
          },
        },
      },
      paymentWebhookLog: {
        _id: {
          needs: { id: true },
          compute(log: { id: string }) {
            return log.id;
          },
        },
      },
    },
  });
}

export const prisma = globalForPrisma.prismaClient ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaClient = prisma;
}

export default prisma;

