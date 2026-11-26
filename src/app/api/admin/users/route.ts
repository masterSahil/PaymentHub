import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getErrorMessage } from "@/lib/utils";

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const usersWithStats = await Promise.all(
      users.map(
        async (u: {
          id: string;
          name: string;
          email: string;
          role: string;
          createdAt: Date;
        }) => {
        const orderCount = await prisma.order.count({
          where: {
            OR: [
              { userId: u.id },
              { user: { path: ["userId"], equals: u.id } },
            ],
          },
        });
        return {
          id: u.id,
          _id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          createdAt: u.createdAt,
          orderCount,
        };
      })
    );

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const totalUsers = usersWithStats.length;
    const customerCount = usersWithStats.filter((u) => u.role !== "admin").length;
    const newThisMonth = usersWithStats.filter(
      (u) => new Date(u.createdAt) >= startOfMonth
    ).length;
    const activeBuyers = usersWithStats.filter((u) => u.orderCount > 0).length;

    return NextResponse.json({
      success: true,
      users: usersWithStats,
      stats: {
        totalUsers,
        customerCount,
        newThisMonth,
        activeBuyers,
      },
    });
  } catch (error: unknown) {
    console.error("[Admin Users GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load users.") },
      { status: 500 }
    );
  }
}
