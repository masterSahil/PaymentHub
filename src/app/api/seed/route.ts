import { NextResponse } from "next/server";
import { seedDatabase } from "@/lib/seed";
import { getErrorMessage } from "@/lib/utils";

export async function POST() {
  try {
    const result = await seedDatabase();
    return NextResponse.json(result);
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: getErrorMessage(error, "Failed to seed database") },
      { status: 500 }
    );
  }
}

