"use client";

import * as React from "react";
import { ArrowDownLeft, ArrowUpRight, BarChart3 } from "lucide-react";
import { posGetReports } from "@/lib/pos-api";
import { formatInr, type PosSalesReport } from "@/lib/types";

export function PosReportsView({ token }: { token: string }) {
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
        setError(err instanceof Error ? err.message : "Failed to load sales dashboard.");
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  React.useEffect(() => {
    void load("today");
  }, [load]);

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="size-5 text-amber-600" />
            Owner Control Dashboard &amp; Reports
          </h1>
          <p className="text-xs text-slate-500">
            Track Payments In, Refunds/Returns Out, Net Collection, GST Liability, Staff Billing &amp; Counter Sessions.
          </p>
        </div>

        <div className="flex rounded-xl border border-slate-200 bg-white p-1">
          {(["today", "7d", "30d", "all"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => void load(r)}
              className={`px-3 py-1.5 rounded-lg font-bold uppercase ${
                range === r ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-red-700 font-medium">
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-400">
          Loading dashboard...
        </div>
      ) : report ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
              <p className="text-emerald-700 font-semibold flex items-center gap-1">
                <ArrowDownLeft className="size-3.5" /> Payments In
              </p>
              <p className="text-xl font-black text-slate-900 mt-1">
                {formatInr(report.summary.totalRevenuePaise)}
              </p>
              <p className="text-[11px] text-slate-500">{report.summary.totalOrders} active bills</p>
            </div>

            <div className="rounded-2xl border border-red-200 bg-white p-4 shadow-xs">
              <p className="text-red-700 font-semibold flex items-center gap-1">
                <ArrowUpRight className="size-3.5" /> Refunds / Returns Out
              </p>
              <p className="text-xl font-black text-red-700 mt-1">
                {formatInr(report.summary.refundsOutPaise)}
              </p>
              <p className="text-[11px] text-slate-500">
                {report.summary.returnedOrdersCount} returned/refunded
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-900 text-white p-4 shadow-xs">
              <p className="text-amber-300 font-semibold">Net Collection</p>
              <p className="text-xl font-black mt-1">
                {formatInr(report.summary.netCollectionPaise)}
              </p>
              <p className="text-[11px] text-slate-300">After returns &amp; refunds</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-slate-500 font-semibold">POS vs Website</p>
              <p className="text-sm font-black text-slate-900 mt-1">
                POS: {formatInr(report.summary.pos.revenuePaise)} ({report.summary.pos.orders})
              </p>
              <p className="text-xs font-semibold text-indigo-700 mt-0.5">
                Web: {formatInr(report.summary.web.revenuePaise)} ({report.summary.web.orders})
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-slate-500 font-semibold">GST Collected</p>
              <p className="text-xl font-black text-slate-900 mt-1">
                {formatInr(report.summary.totalTaxPaise)}
              </p>
              <p className="text-[11px] text-slate-500">
                CGST {formatInr(report.summary.cgstPaise)} • SGST {formatInr(report.summary.sgstPaise)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div>
              <p className="text-[11px] text-slate-500">Cash In</p>
              <p className="text-base font-black text-emerald-700">
                {formatInr(report.summary.payments.CASH)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">UPI In</p>
              <p className="text-base font-black text-indigo-700">
                {formatInr(report.summary.payments.UPI)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Card In</p>
              <p className="text-base font-black text-slate-900">
                {formatInr(report.summary.payments.CARD)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Razorpay (Web) In</p>
              <p className="text-base font-black text-amber-700">
                {formatInr(report.summary.payments.RAZORPAY)}
              </p>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
              <h3 className="font-bold text-slate-800">Staff Billing Performance</h3>
              {report.employees.length === 0 ? (
                <p className="text-slate-400 py-4">No POS bills in this range.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.employees.map((e, i) => (
                    <div key={i} className="py-2 flex justify-between">
                      <span className="font-semibold text-slate-800">
                        {e.name} <span className="text-slate-400 font-normal">({e.orders} bills)</span>
                      </span>
                      <span className="font-bold text-slate-900">{formatInr(e.revenuePaise)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
              <h3 className="font-bold text-slate-800">Section Performance</h3>
              {report.sections.length === 0 ? (
                <p className="text-slate-400 py-4">No section bills in this range.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.sections.map((s, i) => (
                    <div key={i} className="py-2 flex justify-between">
                      <span className="font-semibold text-slate-800">
                        {s.name} <span className="text-slate-400 font-normal">({s.orders} bills)</span>
                      </span>
                      <span className="font-bold text-slate-900">{formatInr(s.revenuePaise)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 font-bold text-slate-800">
              Staff Billing &amp; Counter Session Closing Details
            </div>
            {report.sessions.length === 0 ? (
              <p className="text-slate-400 py-8 text-center">No POS sessions recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500 bg-slate-50/50">
                    <tr>
                      <th className="py-2.5 px-4">Staff / Counter</th>
                      <th className="py-2.5 px-3">Opened / Closed</th>
                      <th className="py-2.5 px-3">Bill Range</th>
                      <th className="py-2.5 px-3 text-center">Bills / Units / Ret</th>
                      <th className="py-2.5 px-3">Notes</th>
                      <th className="py-2.5 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.sessions.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4">
                          <p className="font-bold text-slate-900">{s.employeeName}</p>
                          <p className="text-[11px] text-slate-500">
                            {s.terminalName} ({s.terminalCode})
                            {s.sectionName ? ` • ${s.sectionName}` : ""}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          <p>{new Date(s.openedAt).toLocaleString("en-IN")}</p>
                          {s.closedAt && (
                            <p className="text-[11px] text-slate-400">
                              Closed {new Date(s.closedAt).toLocaleString("en-IN")}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                          {s.firstBillNumber || "—"} → {s.lastBillNumber || "—"}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <strong>{s.totalBillsCount}</strong> bills • {s.totalUnitsSold} units •{" "}
                          {s.returnedBillsCount} ret
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-slate-500 max-w-44 truncate">
                          {s.closingNote || s.openingNote || "—"}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              s.status === "OPEN"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
