import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  buildPaginationResult,
  parseDateRangeFilter,
  parsePaginationParams,
  parseSortOrder,
  requirePermission,
} from "@/lib/api-utils";
import { recordActivity, toAuditActor } from "@/lib/activity";
import { PERMISSIONS } from "@/lib/permissions";
import {
  reconcileOrderWithRazorpay,
  runBatchReconciliation,
} from "@/lib/reconcile";
import { ADMIN_REFUND_WITH_ORDER_INCLUDE } from "@/lib/refunds";
import { getErrorMessage } from "@/lib/utils";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePermission(PERMISSIONS.RECONCILIATION_READ);
    if (auth.errorResponse) return auth.errorResponse;

    const sp = req.nextUrl.searchParams;
    const lookupOrderId = (sp.get("orderId") || "").trim();
    const lookupRefundId = (sp.get("refundId") || "").trim();

    if (lookupOrderId) {
      const order = await prisma.order.findUnique({
        where: { id: lookupOrderId },
        include: {
          refunds: {
            orderBy: { createdAt: "desc" },
          },
        },
      });
      if (!order) {
        return NextResponse.json({ error: "Order not found." }, { status: 404 });
      }
      return NextResponse.json({ success: true, order });
    }

    if (lookupRefundId) {
      const refund = await prisma.refund.findUnique({
        where: { id: lookupRefundId },
        include: ADMIN_REFUND_WITH_ORDER_INCLUDE,
      });
      if (!refund) {
        return NextResponse.json({ error: "Refund not found." }, { status: 404 });
      }
      return NextResponse.json({ success: true, refund });
    }

    // 1. Pending Orders pagination / search / sort
    const { page: ordersPage, limit: ordersLimit } = parsePaginationParams(sp, {
      prefix: "orders",
    });
    const ordersSearch = (sp.get("ordersSearch") || "").trim();
    const ordersSortBy = sp.get("ordersSortBy") || "createdAt";
    const ordersSortOrder = parseSortOrder(sp.get("ordersSortOrder"));
    const ordersDateFilter = parseDateRangeFilter(sp, "orders");

    const ordersWhere: Prisma.OrderWhereInput = {
      status: "pending",
      ...(ordersDateFilter ? { createdAt: ordersDateFilter } : {}),
      ...(ordersSearch
        ? {
            OR: [
              { invoiceNumber: { contains: ordersSearch, mode: "insensitive" } },
              { razorpayOrderId: { contains: ordersSearch, mode: "insensitive" } },
              { userRef: { is: { name: { contains: ordersSearch, mode: "insensitive" } } } },
              { user: { path: ["name"], string_contains: ordersSearch, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    let ordersOrderBy: Prisma.OrderOrderByWithRelationInput[] = [
      { createdAt: ordersSortOrder },
    ];
    if (ordersSortBy === "invoiceNumber") {
      ordersOrderBy = [{ invoiceNumber: ordersSortOrder }, { createdAt: "desc" }];
    } else if (ordersSortBy === "customer") {
      ordersOrderBy = [{ userRef: { name: ordersSortOrder } }, { createdAt: "desc" }];
    } else if (ordersSortBy === "razorpayOrderId") {
      ordersOrderBy = [{ razorpayOrderId: ordersSortOrder }, { createdAt: "desc" }];
    } else if (ordersSortBy === "amount") {
      ordersOrderBy = [{ amount: ordersSortOrder }, { createdAt: "desc" }];
    } else if (ordersSortBy === "status") {
      ordersOrderBy = [{ status: ordersSortOrder }, { createdAt: "desc" }];
    }

    // 2. Processing Refunds pagination / search / sort
    const { page: refundsPage, limit: refundsLimit } = parsePaginationParams(
      sp,
      { prefix: "refunds" }
    );
    const refundsSearch = (sp.get("refundsSearch") || "").trim();
    const refundsSortBy = sp.get("refundsSortBy") || "createdAt";
    const refundsSortOrder = parseSortOrder(sp.get("refundsSortOrder"));
    const refundsDateFilter = parseDateRangeFilter(sp, "refunds");

    const refundsWhere: Prisma.RefundWhereInput = {
      status: "pending",
      ...(refundsDateFilter ? { createdAt: refundsDateFilter } : {}),
      ...(refundsSearch
        ? {
            OR: [
              { razorpayRefundId: { contains: refundsSearch, mode: "insensitive" } },
              { order: { is: { invoiceNumber: { contains: refundsSearch, mode: "insensitive" } } } },
            ],
          }
        : {}),
    };

    let refundsOrderBy: Prisma.RefundOrderByWithRelationInput[] = [
      { createdAt: refundsSortOrder },
    ];
    if (refundsSortBy === "order") {
      refundsOrderBy = [{ order: { invoiceNumber: refundsSortOrder } }, { createdAt: "desc" }];
    } else if (refundsSortBy === "amount") {
      refundsOrderBy = [{ amount: refundsSortOrder }, { createdAt: "desc" }];
    } else if (refundsSortBy === "status") {
      refundsOrderBy = [{ status: refundsSortOrder }, { createdAt: "desc" }];
    }

    // 3. Webhook Logs pagination / search / sort
    const { page: webhooksPage, limit: webhooksLimit } = parsePaginationParams(
      sp,
      { prefix: "webhooks" }
    );
    const webhooksSearch = (sp.get("webhooksSearch") || "").trim();
    const webhooksSortBy = sp.get("webhooksSortBy") || "createdAt";
    const webhooksSortOrder = parseSortOrder(sp.get("webhooksSortOrder"));
    const webhooksDateFilter = parseDateRangeFilter(sp, "webhooks");

    const webhooksConditions: Prisma.PaymentWebhookLogWhereInput[] = [];
    if (webhooksDateFilter) {
      webhooksConditions.push({ createdAt: webhooksDateFilter });
    }
    if (webhooksSearch) {
      webhooksConditions.push({
        OR: [
          { event: { contains: webhooksSearch, mode: "insensitive" } },
          { orderId: { contains: webhooksSearch, mode: "insensitive" } },
          { chargeId: { contains: webhooksSearch, mode: "insensitive" } },
        ],
      });
    }
    const webhooksWhere: Prisma.PaymentWebhookLogWhereInput =
      webhooksConditions.length > 0 ? { AND: webhooksConditions } : {};

    let webhooksOrderBy: Prisma.PaymentWebhookLogOrderByWithRelationInput[] = [
      { createdAt: webhooksSortOrder },
    ];
    if (webhooksSortBy === "event") {
      webhooksOrderBy = [{ event: webhooksSortOrder }, { createdAt: "desc" }];
    } else if (webhooksSortBy === "orderId") {
      webhooksOrderBy = [
        { orderId: webhooksSortOrder },
        { chargeId: webhooksSortOrder },
        { createdAt: "desc" },
      ];
    }

    const [
      totalPendingOrders,
      filteredPendingOrdersCount,
      totalPendingRefunds,
      filteredPendingRefundsCount,
      failedOrdersCount,
      totalWebhookLogs,
      filteredWebhooksCount,
    ] = await Promise.all([
      prisma.order.count({ where: { status: "pending" } }),
      prisma.order.count({ where: ordersWhere }),
      prisma.refund.count({ where: { status: "pending" } }),
      prisma.refund.count({ where: refundsWhere }),
      prisma.order.count({ where: { status: "failed" } }),
      prisma.paymentWebhookLog.count(),
      prisma.paymentWebhookLog.count({ where: webhooksWhere }),
    ]);

    const ordersPag = buildPaginationResult(
      ordersPage,
      ordersLimit,
      filteredPendingOrdersCount
    );
    const refundsPag = buildPaginationResult(
      refundsPage,
      refundsLimit,
      filteredPendingRefundsCount
    );
    const webhooksPag = buildPaginationResult(
      webhooksPage,
      webhooksLimit,
      filteredWebhooksCount
    );

    const [pendingOrders, pendingRefunds, recentWebhookLogs] = await Promise.all([
      prisma.order.findMany({
        where: ordersWhere,
        include: {
          refunds: {
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: ordersOrderBy,
        skip: ordersPag.skip,
        take: ordersPag.take,
      }),
      prisma.refund.findMany({
        where: refundsWhere,
        include: ADMIN_REFUND_WITH_ORDER_INCLUDE,
        orderBy: refundsOrderBy,
        skip: refundsPag.skip,
        take: refundsPag.take,
      }),
      prisma.paymentWebhookLog.findMany({
        where: webhooksWhere,
        orderBy: webhooksOrderBy,
        skip: webhooksPag.skip,
        take: webhooksPag.take,
      }),
    ]);

    return NextResponse.json({
      success: true,
      summary: {
        pendingOrdersCount: totalPendingOrders,
        pendingRefundsCount: totalPendingRefunds,
        failedOrdersCount,
        totalWebhookLogs,
      },
      pendingOrders,
      ordersPagination: {
        page: ordersPag.page,
        limit: ordersPag.limit,
        totalCount: ordersPag.totalCount,
        totalPages: ordersPag.totalPages,
      },
      pendingRefunds,
      refundsPagination: {
        page: refundsPag.page,
        limit: refundsPag.limit,
        totalCount: refundsPag.totalCount,
        totalPages: refundsPag.totalPages,
      },
      recentWebhookLogs,
      webhooksPagination: {
        page: webhooksPag.page,
        limit: webhooksPag.limit,
        totalCount: webhooksPag.totalCount,
        totalPages: webhooksPag.totalPages,
      },
    });
  } catch (error: unknown) {
    console.error("[Admin Reconcile GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load reconciliation data.") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePermission(PERMISSIONS.RECONCILIATION_RUN);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json().catch(() => ({}));
    const orderId =
      typeof body?.orderId === "string" ? body.orderId.trim() : "";

    if (orderId) {
      const single = await reconcileOrderWithRazorpay(orderId);
      await recordActivity({
        req,
        actor: toAuditActor(auth.session),
        action: "reconciliation.single",
        category: "reconciliation",
        entityType: "Order",
        entityId: orderId,
        entityLabel: single.outcome.invoiceNumber || orderId,
        summary: `${auth.session.name} reconciled order ${single.outcome.invoiceNumber || orderId}: ${single.outcome.detail}`,
        metadata: { outcome: single.outcome },
        notification: {
          type: "info",
          title: "Order Reconciled",
          message: `${single.outcome.invoiceNumber || orderId}: ${single.outcome.detail}`,
          href: `/admin/reconciliation?openOrder=${encodeURIComponent(orderId)}`,
          requiredPermission: PERMISSIONS.RECONCILIATION_READ,
        },
      });
      return NextResponse.json({
        success: true,
        mode: "single",
        ...single,
        message: single.outcome.detail,
      });
    }

    const summary = await runBatchReconciliation();
    const changedCount =
      summary.ordersUpdatedToPaid +
      summary.ordersUpdatedToFailed +
      summary.refundsSettled +
      summary.refundsFailed +
      summary.dashboardRefundsImported;

    await recordActivity({
      req,
      actor: toAuditActor(auth.session),
      action: "reconciliation.batch",
      category: "reconciliation",
      entityType: "System",
      entityLabel: `${summary.ordersChecked} orders checked`,
      summary: `${auth.session.name} ran batch Razorpay reconciliation (${summary.ordersChecked} checked, ${changedCount} updates).`,
      metadata: {
        ordersChecked: summary.ordersChecked,
        ordersUpdatedToPaid: summary.ordersUpdatedToPaid,
        ordersUpdatedToFailed: summary.ordersUpdatedToFailed,
        refundsSettled: summary.refundsSettled,
        refundsFailed: summary.refundsFailed,
        dashboardRefundsImported: summary.dashboardRefundsImported,
      },
      notification: {
        type: changedCount > 0 ? "success" : "info",
        title: "Batch Reconciliation Completed",
        message: `Checked ${summary.ordersChecked} orders (${changedCount} updated).`,
        href: "/admin/reconciliation",
        requiredPermission: PERMISSIONS.RECONCILIATION_READ,
      },
    });

    return NextResponse.json({
      success: true,
      mode: "batch",
      summary,
      message:
        changedCount > 0 || summary.outcomes.length > 0
          ? `Synced ${summary.ordersChecked} orders: ${summary.ordersUpdatedToPaid} marked Paid, ${summary.ordersUpdatedToFailed} marked Failed, ${summary.refundsSettled} refunds settled, ${summary.dashboardRefundsImported} refunds imported.`
          : `Checked ${summary.ordersChecked} orders and ${summary.refundsChecked} pending refunds — all records match Razorpay.`,
    });
  } catch (error: unknown) {
    console.error("[Admin Reconcile POST Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Reconciliation failed.") },
      { status: 500 }
    );
  }
}
