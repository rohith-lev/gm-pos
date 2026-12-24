"use client";

import * as React from "react";
import * as XLSX from "xlsx";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Download,
  Wallet,
} from "lucide-react";
import { posAcknowledgeSession, posGetReports } from "@/lib/pos-api";
import { formatInr, type PosSalesReport } from "@/lib/types";

function rupees(paise: number): number {
  return Number((paise / 100).toFixed(2));
}

export function PosReportsView({ token }: { token: string }) {
  const [range, setRange] = React.useState<"today" | "7d" | "30d" | "all" | "custom">("today");
  const [fromDate, setFromDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [toDate, setToDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = React.useState<PosSalesReport | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [ackingId, setAckingId] = React.useState<string | null>(null);
  const [selectedStaffId, setSelectedStaffId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const reqSeqRef = React.useRef(0);

  const load = React.useCallback(
    async (r: "today" | "7d" | "30d" | "all" | "custom", customFrom?: string, customTo?: string) => {
      const seq = ++reqSeqRef.current;
      setRange(r);
      setLoading(true);
      setError(null);
      try {
        const data = await posGetReports(
          token,
          r,
          r === "custom" ? { from: customFrom || fromDate, to: customTo || toDate } : undefined,
        );
        if (seq !== reqSeqRef.current) return;
        setReport(data);
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        setError(err instanceof Error ? err.message : "Failed to load sales dashboard.");
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [fromDate, toDate, token],
  );

  React.useEffect(() => {
    void load("today");
  }, [load]);

  async function handleAcknowledge(sessionId: string) {
    setAckingId(sessionId);
    setError(null);
    try {
      await posAcknowledgeSession(token, sessionId);
      await load(range);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to acknowledge EOD session.");
    } finally {
      setAckingId(null);
    }
  }

  function handleExportExcel() {
    if (!report) return;
    const wb = XLSX.utils.book_new();

    // Sheet 1: Auditor GST Summary (Sale-based, not HSN)
    const summaryRows = [
      { Metric: "Report Period", Value: report.summary.range.toUpperCase() },
      { Metric: "Generated At", Value: new Date().toLocaleString("en-IN") },
      { Metric: "Active Paid Bills", Value: report.summary.totalOrders },
      { Metric: "Returned Bills", Value: report.summary.returnedOrdersCount },
      { Metric: "Gross Sales (INR)", Value: rupees(report.summary.totalRevenuePaise) },
      { Metric: "Returns / Refunds Out (INR)", Value: rupees(report.summary.refundsOutPaise) },
      { Metric: "Net Collection (INR)", Value: rupees(report.summary.netCollectionPaise) },
      { Metric: "Gross GST on Sales (INR)", Value: rupees(report.summary.grossTaxPaise) },
      { Metric: "GST Reversed on Returns (INR)", Value: rupees(report.summary.returnedTaxPaise) },
      { Metric: "Net GST Payable (INR)", Value: rupees(report.summary.totalTaxPaise) },
      { Metric: "Net CGST Payable (INR)", Value: rupees(report.summary.cgstPaise) },
      { Metric: "Net SGST Payable (INR)", Value: rupees(report.summary.sgstPaise) },
      { Metric: "Cash Tendered by Customers (INR)", Value: rupees(report.summary.cashTender.cashTenderedPaise) },
      { Metric: "Cash Change Returned (INR)", Value: rupees(report.summary.cashTender.cashChangeGivenPaise) },
      { Metric: "Net Cash Sales (INR)", Value: rupees(report.summary.cashTender.cashSalesPaise) },
      { Metric: "Cash Refunds Out (INR)", Value: rupees(report.summary.cashTender.cashRefundsOutPaise) },
      { Metric: "Net Cash In Hand (INR)", Value: rupees(report.summary.cashTender.netCashInHandPaise) },
      { Metric: "UPI Collection (INR)", Value: rupees(report.summary.payments.UPI) },
      { Metric: "Card Collection (INR)", Value: rupees(report.summary.payments.CARD) },
    ];
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, wsSummary, "GST Summary");

    // Sheet 2: Sale-based GST Rate Slabs
    const slabRows = report.gstSlabs.map((s) => ({
      "GST Rate (%)": `${s.gstRate}%`,
      "Gross Taxable Sale (INR)": rupees(s.grossTaxablePaise),
      "Returns Taxable Reversed (INR)": rupees(s.returnedTaxablePaise),
      "Net Taxable Sale (INR)": rupees(s.netTaxablePaise),
      "CGST (INR)": rupees(s.cgstPaise),
      "SGST (INR)": rupees(s.sgstPaise),
      "Net GST Payable (INR)": rupees(s.netTaxPaise),
    }));
    const wsSlabs = XLSX.utils.json_to_sheet(slabRows);
    XLSX.utils.book_append_sheet(wb, wsSlabs, "Sale GST Slabs");

    // Sheet 3: Bill-wise Sales Register
    const salesRows = report.salesRegister.map((b) => ({
      "Bill Number": b.billNumber,
      "Date & Time": new Date(b.createdAt).toLocaleString("en-IN"),
      Status: b.status,
      Counter: b.counterName,
      Section: b.sectionName,
      "Billed By": b.billedByName,
      "Customer Name": b.customerName,
      "Customer Mobile": b.customerPhone,
      "Taxable Value (INR)": rupees(b.taxablePaise),
      "CGST (INR)": rupees(b.cgstPaise),
      "SGST (INR)": rupees(b.sgstPaise),
      "Total GST (INR)": rupees(b.taxPaise),
      "Discount (INR)": rupees(b.discountPaise),
      "Bill Total (INR)": rupees(b.totalPaise),
      "Payment Mode": b.paymentMethods,
      "Cash Tendered (INR)": rupees(b.cashTenderedPaise),
      "Change Returned (INR)": rupees(b.cashChangePaise),
    }));
    const wsSales = XLSX.utils.json_to_sheet(salesRows);
    XLSX.utils.book_append_sheet(wb, wsSales, "Sales Register");

    // Sheet 4: Returns & Credit Notes
    const returnRows = report.returnsRegister.map((r) => ({
      "Return ID": r.id,
      "Original Bill #": r.billNumber,
      "Return Date": new Date(r.createdAt).toLocaleString("en-IN"),
      Customer: r.customerName,
      Mobile: r.customerPhone,
      "Refund Mode": r.refundMethod,
      "Refund Amount (INR)": rupees(r.refundPaise),
      "Taxable Reversed (INR)": rupees(r.taxableReversedPaise),
      "CGST Reversed (INR)": rupees(r.cgstReversedPaise),
      "SGST Reversed (INR)": rupees(r.sgstReversedPaise),
      "Total GST Reversed (INR)": rupees(r.taxReversedPaise),
      Reason: r.reason,
      "Processed By": r.processedByName,
    }));
    const wsReturns = XLSX.utils.json_to_sheet(returnRows);
    XLSX.utils.book_append_sheet(wb, wsReturns, "Returns Credit Notes");

    // Sheet 5: Counter Sessions EOD
    const sessionRows = report.sessions.map((s) => ({
      Staff: s.employeeName || "Staff",
      Counter: `${s.terminalName} (${s.terminalCode})`,
      Section: s.sectionName || "-",
      Status: s.status,
      "Opened At": new Date(s.openedAt).toLocaleString("en-IN"),
      "Closed At": s.closedAt ? new Date(s.closedAt).toLocaleString("en-IN") : "-",
      "Bills Count": s.totalBillsCount,
      "Units Sold": s.totalUnitsSold,
      "Returns Count": s.returnedBillsCount,
      "Opening Float (INR)": rupees(s.openingCashPaise),
      "Cash Sales (INR)": rupees(s.cashSalesPaise),
      "Cash Refunds (INR)": rupees(s.cashRefundsPaise),
      "Expected Cash (INR)": rupees(s.expectedCashPaise),
      "Closing Counted Cash (INR)":
        s.closingCashPaise !== null ? rupees(s.closingCashPaise) : "-",
      "Variance (INR)":
        s.cashVariancePaise !== null ? rupees(s.cashVariancePaise) : "-",
      "Admin EOD Acknowledged": s.acknowledgedAt
        ? `${s.acknowledgedByName || "Owner"} (${new Date(s.acknowledgedAt).toLocaleString("en-IN")})`
        : "Pending",
    }));
    const wsSessions = XLSX.utils.json_to_sheet(sessionRows);
    XLSX.utils.book_append_sheet(wb, wsSessions, "Counter Sessions EOD");

    // Sheet 6: Staff Billing Performance
    const staffRows = report.employees.map((e) => ({
      Staff: e.name,
      "Bills Count": e.orders,
      "Returned Bills": e.returnedOrders,
      "Units Sold": e.unitsSold,
      "Gross Sales (INR)": rupees(e.revenuePaise),
      "Discounts (INR)": rupees(e.discountPaise),
      "Refunds (INR)": rupees(e.refundsPaise),
      "Net Sales (INR)": rupees(e.netRevenuePaise),
      "Cash (INR)": rupees(e.cashPaise),
      "UPI (INR)": rupees(e.upiPaise),
      "Card (INR)": rupees(e.cardPaise),
    }));
    const wsStaff = XLSX.utils.json_to_sheet(staffRows);
    XLSX.utils.book_append_sheet(wb, wsStaff, "Staff Performance");

    // Sheet 7: Drawer Paid-Outs & Top Products
    if (report.expensesRegister && report.expensesRegister.length > 0) {
      const expRows = report.expensesRegister.map((ex) => ({
        Date: new Date(ex.createdAt).toLocaleString("en-IN"),
        Counter: ex.counterName,
        Staff: ex.recordedByName,
        "Amount (INR)": rupees(ex.amountPaise),
        Reason: ex.reason,
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expRows), "Drawer Paid Outs");
    }

    if (report.topProducts && report.topProducts.length > 0) {
      const prodRows = report.topProducts.map((tp) => ({
        SKU: tp.sku,
        Product: tp.productName,
        Variant: tp.variantLabel,
        "Units Sold": tp.unitsSold,
        "Revenue (INR)": rupees(tp.revenuePaise),
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prodRows), "Top Products");
    }

    const dateTag = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `GM-Garments-GST-Auditor-Report-${range}-${dateTag}.xlsx`);
  }

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="size-5 text-amber-600" />
            Owner Control Dashboard &amp; GST Reports
          </h1>
          <p className="text-xs text-slate-500">
            Track Cash Tender, Sale-Based GST Liability, Counter Sessions EOD Acknowledgement &amp; Auditor Excel Export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="text-[11px] font-semibold text-slate-700"
            />
            <span className="text-slate-400">→</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="text-[11px] font-semibold text-slate-700"
            />
            <button
              type="button"
              onClick={() => void load("custom", fromDate, toDate)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                range === "custom"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              Apply
            </button>
          </div>

          {report && (
            <button
              type="button"
              disabled={loading}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-bold text-white hover:bg-emerald-500 shadow-xs disabled:opacity-50"
            >
              <Download className="size-3.5" />
              Export GST Excel (.xlsx)
            </button>
          )}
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
                <ArrowDownLeft className="size-3.5" /> Gross Sales In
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
              <p className="text-slate-500 font-semibold">Payment Split</p>
              <p className="text-xs font-bold text-emerald-700 mt-1">
                Cash: {formatInr(report.summary.payments.CASH)}
              </p>
              <p className="text-xs font-bold text-indigo-700">
                UPI: {formatInr(report.summary.payments.UPI)}
              </p>
              <p className="text-xs font-bold text-slate-700">
                Card: {formatInr(report.summary.payments.CARD)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-slate-500 font-semibold">Net GST on Sales</p>
              <p className="text-xl font-black text-slate-900 mt-1">
                {formatInr(report.summary.totalTaxPaise)}
              </p>
              <p className="text-[11px] text-slate-500">
                CGST {formatInr(report.summary.cgstPaise)} • SGST {formatInr(report.summary.sgstPaise)}
              </p>
            </div>
          </div>

          {/* Cash Tender & Drawer Tracking */}
          <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs space-y-2">
            <h3 className="font-bold text-slate-800 flex items-center gap-1.5">
              <Wallet className="size-4 text-emerald-600" />
              Cash Tender Tracking
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pt-1">
              <div>
                <p className="text-[11px] text-slate-500">Cash Tendered</p>
                <p className="text-base font-black text-slate-900">
                  {formatInr(report.summary.cashTender.cashTenderedPaise)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Change Returned</p>
                <p className="text-base font-black text-amber-700">
                  {formatInr(report.summary.cashTender.cashChangeGivenPaise)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Net Cash Sales</p>
                <p className="text-base font-black text-emerald-700">
                  {formatInr(report.summary.cashTender.cashSalesPaise)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Cash Refunds Out</p>
                <p className="text-base font-black text-red-700">
                  {formatInr(report.summary.cashTender.cashRefundsOutPaise)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Drawer Paid-Outs</p>
                <p className="text-base font-black text-amber-700">
                  {formatInr(report.summary.cashTender.cashExpensesOutPaise ?? 0)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Net Cash In Hand</p>
                <p className="text-base font-black text-slate-900">
                  {formatInr(report.summary.cashTender.netCashInHandPaise)}
                </p>
              </div>
            </div>
          </div>

          {/* Top Products & Low Stock Alerts */}
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
              <h3 className="font-bold text-slate-800">Top-Selling Products (In Range)</h3>
              {!report.topProducts || report.topProducts.length === 0 ? (
                <p className="text-slate-400 py-4">No product sales in this range.</p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                  {report.topProducts.map((tp) => (
                    <div key={tp.sku} className="py-2 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-slate-800">{tp.productName}</p>
                        <p className="text-[11px] text-slate-500">
                          {tp.variantLabel} • {tp.sku}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-slate-900">{formatInr(tp.revenuePaise)}</p>
                        <p className="text-[10px] text-slate-500">{tp.unitsSold} units</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-red-200 bg-white p-4 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-red-800">Low Stock Alerts (≤ 5 units)</h3>
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                  {report.lowStockProducts?.length ?? 0} items
                </span>
              </div>
              {!report.lowStockProducts || report.lowStockProducts.length === 0 ? (
                <p className="text-slate-400 py-4">All active POS items are well stocked.</p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                  {report.lowStockProducts.map((lp) => (
                    <div key={lp.id} className="py-2 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-slate-800">{lp.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {[lp.size, lp.colorName].filter(Boolean).join(" / ") || lp.sku}
                          {lp.rackLocation ? ` • Rack ${lp.rackLocation}` : ""}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          lp.stock <= 0
                            ? "bg-red-600 text-white"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {lp.stock <= 0 ? "OUT OF STOCK" : `${lp.stock} left`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Sale-Based GST Breakdown (Not HSN) */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="font-bold text-slate-800">
                GST Summary by Sale Rate Slab (Sale-Based, Net of Returns)
              </span>
              <span className="text-[11px] text-slate-500">
                Gross GST {formatInr(report.summary.grossTaxPaise)} − Returns{" "}
                {formatInr(report.summary.returnedTaxPaise)} ={" "}
                <strong className="text-slate-900">{formatInr(report.summary.totalTaxPaise)}</strong>
              </span>
            </div>
            {report.gstSlabs.length === 0 ? (
              <p className="text-slate-400 py-6 text-center">No taxable sales in this range.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500 bg-slate-50/50">
                    <tr>
                      <th className="py-2.5 px-4">GST Slab</th>
                      <th className="py-2.5 px-3 text-right">Gross Taxable</th>
                      <th className="py-2.5 px-3 text-right">Returns Reversed</th>
                      <th className="py-2.5 px-3 text-right">Net Taxable Sale</th>
                      <th className="py-2.5 px-3 text-right">CGST</th>
                      <th className="py-2.5 px-3 text-right">SGST</th>
                      <th className="py-2.5 px-4 text-right">Net GST Payable</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.gstSlabs.map((slab) => (
                      <tr key={slab.gstRate}>
                        <td className="py-2.5 px-4 font-bold text-slate-900">{slab.gstRate}% GST</td>
                        <td className="py-2.5 px-3 text-right">{formatInr(slab.grossTaxablePaise)}</td>
                        <td className="py-2.5 px-3 text-right text-red-700">
                          {slab.returnedTaxablePaise > 0
                            ? `-${formatInr(slab.returnedTaxablePaise)}`
                            : "₹0.00"}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold">
                          {formatInr(slab.netTaxablePaise)}
                        </td>
                        <td className="py-2.5 px-3 text-right">{formatInr(slab.cgstPaise)}</td>
                        <td className="py-2.5 px-3 text-right">{formatInr(slab.sgstPaise)}</td>
                        <td className="py-2.5 px-4 text-right font-black text-slate-900">
                          {formatInr(slab.netTaxPaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-800">
                Staff Billing &amp; Customer Purchase Details
              </span>
              <span className="text-[11px] text-slate-500">
                Click &ldquo;View Bills&rdquo; on any staff member to inspect every bill &amp; item sold
              </span>
            </div>
            {report.employees.length === 0 ? (
              <p className="text-slate-400 py-6 text-center">No POS bills in this range.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500 bg-slate-50/50">
                    <tr>
                      <th className="py-2.5 px-4">Staff Name</th>
                      <th className="py-2.5 px-3 text-center">Bills / Units / Ret</th>
                      <th className="py-2.5 px-3 text-right">Gross Sales</th>
                      <th className="py-2.5 px-3 text-right">Discounts</th>
                      <th className="py-2.5 px-3 text-right">Refunds</th>
                      <th className="py-2.5 px-3 text-right">Net Sales</th>
                      <th className="py-2.5 px-3 text-right">Cash / UPI / Card</th>
                      <th className="py-2.5 px-3 text-right">Avg Bill</th>
                      <th className="py-2.5 px-4 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.employees.map((e) => {
                      const isExpanded = selectedStaffId === e.id;
                      const avgPaise = e.orders > 0 ? Math.round(e.revenuePaise / e.orders) : 0;
                      return (
                        <React.Fragment key={e.id}>
                          <tr className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-bold text-slate-900">{e.name}</td>
                            <td className="py-2.5 px-3 text-center">
                              <strong>{e.orders}</strong> bills • {e.unitsSold} units •{" "}
                              <span className={e.returnedOrders > 0 ? "text-red-700 font-semibold" : "text-slate-400"}>
                                {e.returnedOrders} ret
                              </span>
                              {(e.returnsProcessedCount ?? 0) > 0 && (
                                <p className="text-[10px] text-amber-700 font-semibold">
                                  Accepted {e.returnsProcessedCount} return(s) ({formatInr(e.returnsProcessedPaise ?? 0)})
                                </p>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold">
                              {formatInr(e.revenuePaise)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-amber-700">
                              {e.discountPaise > 0 ? formatInr(e.discountPaise) : "₹0.00"}
                            </td>
                            <td className="py-2.5 px-3 text-right text-red-700">
                              {e.refundsPaise > 0 ? `-${formatInr(e.refundsPaise)}` : "₹0.00"}
                            </td>
                            <td className="py-2.5 px-3 text-right font-black text-emerald-700">
                              {formatInr(e.netRevenuePaise)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-[11px] text-slate-600">
                              {formatInr(e.cashPaise)} / {formatInr(e.upiPaise)} / {formatInr(e.cardPaise)}
                            </td>
                            <td className="py-2.5 px-3 text-right">{formatInr(avgPaise)}</td>
                            <td className="py-2.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => setSelectedStaffId(isExpanded ? null : e.id)}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                              >
                                {isExpanded ? "Hide Bills" : `View Bills (${e.bills.length})`}
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr>
                              <td colSpan={9} className="bg-slate-50/80 px-4 py-3">
                                <div className="space-y-2">
                                  <p className="text-[11px] font-bold text-slate-700">
                                    Bills &amp; Items Sold by {e.name}
                                  </p>
                                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                                    <table className="w-full text-left text-[11px]">
                                      <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                                        <tr>
                                          <th className="py-2 px-3">Bill # / Time</th>
                                          <th className="py-2 px-3">Customer</th>
                                          <th className="py-2 px-3">Items Purchased</th>
                                          <th className="py-2 px-3">Mode</th>
                                          <th className="py-2 px-3 text-right">Total</th>
                                          <th className="py-2 px-3 text-right">Status</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {e.bills.map((b) => (
                                          <tr key={b.billNumber}>
                                            <td className="py-2 px-3 align-top">
                                              <p className="font-mono font-bold text-slate-900">
                                                {b.billNumber}
                                              </p>
                                              <p className="text-[10px] text-slate-500">
                                                {new Date(b.createdAt).toLocaleString("en-IN")}
                                              </p>
                                              <p className="text-[10px] text-slate-400">
                                                {b.counterName} • {b.sectionName}
                                              </p>
                                            </td>
                                            <td className="py-2 px-3 align-top">
                                              <p className="font-semibold text-slate-800">
                                                {b.customerName}
                                              </p>
                                              <p className="text-[10px] text-slate-500">
                                                {b.customerPhone}
                                              </p>
                                            </td>
                                            <td className="py-2 px-3 align-top space-y-0.5">
                                              {b.items.map((it, idx) => (
                                                <div key={idx} className="text-slate-700">
                                                  <span className="font-semibold">{it.productName}</span>{" "}
                                                  <span className="text-slate-400">
                                                    ({it.variantLabel})
                                                  </span>{" "}
                                                  × <strong>{it.quantity}</strong>{" "}
                                                  <span className="text-slate-500">
                                                    ({formatInr(it.totalPaise)})
                                                  </span>
                                                </div>
                                              ))}
                                            </td>
                                            <td className="py-2 px-3 align-top font-semibold text-slate-700">
                                              {b.paymentMethods}
                                            </td>
                                            <td className="py-2 px-3 align-top text-right font-bold text-slate-900">
                                              {formatInr(b.totalPaise)}
                                              {b.discountPaise > 0 && (
                                                <p className="text-[10px] font-normal text-amber-700">
                                                  Disc: {formatInr(b.discountPaise)}
                                                </p>
                                              )}
                                            </td>
                                            <td className="py-2 px-3 align-top text-right">
                                              <span
                                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                                  b.status === "RETURNED"
                                                    ? "bg-red-100 text-red-700"
                                                    : "bg-emerald-100 text-emerald-800"
                                                }`}
                                              >
                                                {b.status}
                                              </span>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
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

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 font-bold text-slate-800">
              Staff Billing, Cash Counter &amp; EOD Closing Acknowledgement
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
                      <th className="py-2.5 px-3 text-right">Opening</th>
                      <th className="py-2.5 px-3 text-right">Expected</th>
                      <th className="py-2.5 px-3 text-right">Closing</th>
                      <th className="py-2.5 px-3 text-right">Variance</th>
                      <th className="py-2.5 px-3 text-center">Bills / Ret</th>
                      <th className="py-2.5 px-4 text-right">EOD Ack</th>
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
                          <p className="text-[10px] font-mono text-slate-400">
                            {s.firstBillNumber || "—"} → {s.lastBillNumber || "—"}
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
                        <td className="py-2.5 px-3 text-right">{formatInr(s.openingCashPaise)}</td>
                        <td className="py-2.5 px-3 text-right font-semibold">
                          {formatInr(s.expectedCashPaise)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold">
                          {s.closingCashPaise !== null ? formatInr(s.closingCashPaise) : "—"}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold">
                          {s.cashVariancePaise !== null ? (
                            <span
                              className={
                                s.cashVariancePaise === 0
                                  ? "text-emerald-700"
                                  : s.cashVariancePaise > 0
                                    ? "text-indigo-700"
                                    : "text-red-700"
                              }
                            >
                              {s.cashVariancePaise >= 0 ? "+" : "-"}
                              {formatInr(Math.abs(s.cashVariancePaise))}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <strong>{s.totalBillsCount}</strong> / {s.returnedBillsCount}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {s.status === "OPEN" ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              OPEN
                            </span>
                          ) : s.acknowledgedAt ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              <CheckCircle2 className="size-3" />
                              Ack by {s.acknowledgedByName || "Owner"}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={ackingId === s.id}
                              onClick={() => void handleAcknowledge(s.id)}
                              className="rounded-lg bg-amber-500 px-2.5 py-1 text-[10px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                            >
                              {ackingId === s.id ? "Saving..." : "Acknowledge EOD"}
                            </button>
                          )}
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
