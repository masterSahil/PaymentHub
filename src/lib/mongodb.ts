import { prisma } from "./prisma";

/**
 * @deprecated The project has been migrated to PostgreSQL + Prisma.
 * Use `import { prisma } from "@/lib/prisma"` instead.
 */
export async function connectToDatabase() {
  return prisma;
}

export default prisma;
