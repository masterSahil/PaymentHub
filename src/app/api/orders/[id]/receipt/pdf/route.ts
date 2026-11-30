import { NextRequest, NextResponse } from "next/server";
import { getAuthorizedReceiptOrder } from "@/lib/receipt-service";
import { generateReceiptPdfBuffer } from "@/lib/receipt-pdf";
import { getErrorMessage } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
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

    const pdfBytes = await generateReceiptPdfBuffer(result.order);
    const download = req.nextUrl.searchParams.get("download") === "1";
    const safeInvoice =
      result.order.invoiceNumber.replace(/[^a-zA-Z0-9._-]+/g, "-") ||
      result.order.id;

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${
          download ? "attachment" : "inline"
        }; filename="${safeInvoice}.pdf"`,
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error: unknown) {
    console.error("[Receipt PDF Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to generate receipt PDF.") },
      { status: 500 }
    );
  }
}

