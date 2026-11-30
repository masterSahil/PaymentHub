import { NextRequest, NextResponse } from "next/server";
import { getAuthorizedReceiptOrder } from "@/lib/receipt-service";
import { getErrorMessage } from "@/lib/utils";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const result = await getAuthorizedReceiptOrder(id);

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({
      success: true,
      order: result.order,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to fetch receipt.") },
      { status: 500 }
    );
  }
}
