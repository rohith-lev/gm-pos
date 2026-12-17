"use client";

import * as React from "react";
import { BarChart3, X } from "lucide-react";
import { posGetReports } from "@/lib/pos-api";
import { formatInr, type PosSalesReport } from "@/lib/types";

export function PosReportsModal({
  open,
  onClose,
  token,
}: {
  open: boolean;
  onClose: () => void;
  token: string;
}) {
  const [range, setRange] = React.useState<"today" | "7d" | "30d" | "all">("today");
  const [report, setReport] = React.useState<PosSalesReport | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(
    async (r: "today" | "7d" | "30d" | "all") => {
      setLoading(true);
      setError(null);
      try {
        const data = await posGetReports(token, r);
        setReport(data);
        setRange(r);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load sales report.");
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  React.useEffect(() => {
    if (open) void load(range);
  }, [open, range, load]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
      <div className="w-full max-w-4xl max-h-[88vh] rounded-2xl bg-white shadow-xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="size-4 text-amber-600" />
            Sales Dashboard &amp; Reports (Owner Only)
          </h2>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs">
              {(["today", "7d", "30d", "all"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => void load(r)}
                  className={`px-2.5 py-1 rounded font-semibold uppercase ${
                    range === r ? "bg-slate-900 text-white" : "text-slate-600"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <button type="button" onClick={onClose}>
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700 font-medium">
              {error}
            </div>
          )}

          {loading && !report ? (
            <p className="text-center py-12 text-slate-400">Loading sales dashboard...</p>
          ) : report ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50">
                  <p className="text-slate-500">Total Revenue</p>
                  <p className="text-lg font-black text-slate-900 mt-1">
                    {formatInr(report.summary.totalRevenuePaise)}
                  </p>
                  <p className="text-[11px] text-slate-500">{report.summary.totalOrders} orders</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5 bg-amber-50/50">
                  <p className="text-amber-800 font-semibold">Retail POS Sales</p>
                  <p className="text-lg font-black text-slate-900 mt-1">
                    {formatInr(report.summary.pos.revenuePaise)}
                  </p>
                  <p className="text-[11px] text-slate-500">{report.summary.pos.orders} bills</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5 bg-indigo-50/50">
                  <p className="text-indigo-800 font-semibold">Website Sales</p>
                  <p className="text-lg font-black text-slate-900 mt-1">
                    {formatInr(report.summary.web.revenuePaise)}
                  </p>
                  <p className="text-[11px] text-slate-500">{report.summary.web.orders} orders</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5 bg-emerald-50/50">
                  <p className="text-emerald-800 font-semibold">Total GST Collected</p>
                  <p className="text-lg font-black text-slate-900 mt-1">
                    {formatInr(report.summary.totalTaxPaise)}
                  </p>
                  <p className="text-[11px] text-slate-500">CGST + SGST</p>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 rounded-xl border border-slate-200 p-3 bg-white">
                <div>
                  <p className="text-[10px] text-slate-500">Cash</p>
                  <p className="font-bold">{formatInr(report.summary.payments.CASH)}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">UPI</p>
                  <p className="font-bold">{formatInr(report.summary.payments.UPI)}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Card</p>
                  <p className="font-bold">{formatInr(report.summary.payments.CARD)}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Razorpay (Web)</p>
                  <p className="font-bold">{formatInr(report.summary.payments.RAZORPAY)}</p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                  <h3 className="font-bold text-slate-800">Employee POS Performance</h3>
                  {report.employees.length === 0 ? (
                    <p className="text-slate-400">No POS bills in range.</p>
                  ) : (
                    report.employees.map((e, i) => (
                      <div key={i} className="flex justify-between border-b border-slate-100 pb-1">
                        <span>{e.name} ({e.orders} bills)</span>
                        <span className="font-bold">{formatInr(e.revenuePaise)}</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                  <h3 className="font-bold text-slate-800">Section Performance</h3>
                  {report.sections.length === 0 ? (
                    <p className="text-slate-400">No section bills in range.</p>
                  ) : (
                    report.sections.map((s, i) => (
                      <div key={i} className="flex justify-between border-b border-slate-100 pb-1">
                        <span>{s.name} ({s.orders} bills)</span>
                        <span className="font-bold">{formatInr(s.revenuePaise)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                <h3 className="font-bold text-slate-800">Recent Bill-Based Cashier Sessions</h3>
                {report.sessions.length === 0 ? (
                  <p className="text-slate-400">No POS sessions yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {report.sessions.map((s) => (
                      <div key={s.id} className="py-2 flex flex-wrap justify-between gap-2">
                        <div>
                          <span className="font-bold">{s.employeeName}</span> • {s.terminalName}
                          <span className="ml-2 text-[10px] rounded bg-slate-100 px-1.5 py-0.5">
                            {s.status}
                          </span>
                          <p className="text-[10px] text-slate-500 font-mono">
                            {s.firstBillNumber || "—"} → {s.lastBillNumber || "—"}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="font-bold">{s.totalBillsCount} bills</span>
                          <p className="text-[10px] text-slate-500">
                            {s.totalUnitsSold} units • {s.returnedBillsCount} returns
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
