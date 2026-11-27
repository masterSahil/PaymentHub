"use client";

import React from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

export interface DailyActivityPoint {
  day: string;
  amount: number;
  ordersCount?: number;
  heightPercent?: number;
}

interface PaymentActivityChartProps {
  data: DailyActivityPoint[];
  weeklyVolume: number;
  loading?: boolean;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    value?: number;
    payload?: DailyActivityPoint;
  }>;
  label?: string;
}

function formatAxisINR(value: number): string {
  if (value === 0) return "₹0";
  if (value >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(1)}k`;
  return `₹${Math.round(value)}`;
}

function ChartTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  const amount = Number(payload[0]?.value ?? 0);
  const ordersCount = point?.ordersCount ?? 0;

  return (
    <div className="rounded-xl bg-white border border-slate-200 shadow-lg px-3.5 py-2.5 text-sm min-w-[160px]">
      <div className="font-semibold text-slate-900 mb-1">{label}</div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500">Captured</span>
        <span className="font-bold text-blue-600 tabular-nums">
          ₹{amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 mt-0.5">
        <span className="text-slate-500">Orders</span>
        <span className="font-semibold text-slate-700 tabular-nums">
          {ordersCount}
        </span>
      </div>
    </div>
  );
}

/** Interactive 7-day net payment revenue area chart powered by Recharts. */
export default function PaymentActivityChart({
  data,
  weeklyVolume,
  loading = false,
}: PaymentActivityChartProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            Payment Activity
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Net captured volume over the last 7 days
          </p>
        </div>
        <div className="text-right shrink-0">
          <div className="text-base font-bold text-slate-900 tabular-nums">
            ₹{weeklyVolume.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </div>
          <div className="text-xs font-medium text-slate-400">
            7-day total
          </div>
        </div>
      </div>

      <div className="p-5 flex-1 min-h-[260px] flex flex-col justify-center">
        {loading ? (
          <div className="h-[220px] w-full rounded-xl bg-slate-100/80 animate-pulse" />
        ) : (
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data}
                margin={{ top: 10, right: 10, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="apexPaymentGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563eb" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#2563eb" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#e2e8f0"
                />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#94a3b8", fontSize: 12, fontWeight: 500 }}
                  dy={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatAxisINR}
                  tick={{ fill: "#94a3b8", fontSize: 12, fontWeight: 500 }}
                  width={56}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ stroke: "#cbd5e1", strokeWidth: 1, strokeDasharray: "4 4" }}
                />
                <Area
                  type="monotone"
                  dataKey="amount"
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  fill="url(#apexPaymentGradient)"
                  dot={{ r: 3, fill: "#ffffff", stroke: "#2563eb", strokeWidth: 2 }}
                  activeDot={{ r: 5, fill: "#2563eb", stroke: "#ffffff", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}

