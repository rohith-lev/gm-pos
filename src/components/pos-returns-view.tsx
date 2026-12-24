"use client";

import * as React from "react";
import { Clock, RotateCcw, Search, CheckCircle2, AlertTriangle } from "lucide-react";
import { posListOrders, posReturnOrder } from "@/lib/pos-api";
import { formatInr, type PosOrder, type PosSession } from "@/lib/types";

export function PosReturnsView({
  token,
  isStaff = false,
  activeSession,
  onOpenSessionClick,
  onReturnSuccess,
  onStartExchange,
  initialBillNumber,
  onClearInitialBill,
  onAuthError,
  onStatusBanner,
}: {
  token: string;
  isStaff?: boolean;
  activeSession: PosSession | null;
  onOpenSessionClick: () => void;
  onReturnSuccess: () => void;
  onStartExchange?: (customer: { name: string; phone: string }) => void;
  initialBillNumber?: string | null;
  onClearInitialBill?: () => void;
  onAuthError: () => void;
  onStatusBanner: (banner: { type: "ok" | "err"; text: string }) => void;
}) {
  const [billQuery, setBillQuery] = React.useState(initialBillNumber || "");
  const [searching, setSearching] = React.useState(false);
  const [matches, setMatches] = React.useState<PosOrder[]>([]);
  const [selectedBill, setSelectedBill] = React.useState<PosOrder | null>(null);
  const [returnQty, setReturnQty] = React.useState<Record<string, number>>({});
  const [refundMethod, setRefundMethod] = React.useState<"CASH" | "UPI" | "CARD">("CASH");
  const [reason, setReason] = React.useState("Size / fit exchange");
  const [managerPin, setManagerPin] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const inputRef = React.useRef<HTMLInputElement>(null);

  const selectBillForReturn = React.useCallback((bill: PosOrder) => {
    setSelectedBill(bill);
    const initial: Record<string, number> = {};
    for (const it of bill.items) {
      const returnable = Math.max(0, it.quantity - (it.returnedQuantity ?? 0));
      initial[it.id] = returnable > 0 ? 0 : 0;
    }
    setReturnQty(initial);
    setError(null);
  }, []);

  const lookupBill = React.useCallback(
    async (rawQuery: string) => {
      const q = rawQuery.trim();
      if (!q) {
        setError("Enter or scan a Bill ID (e.g. POS-20261221-000017).");
        return;
      }
      setSearching(true);
      setError(null);
      try {
        const res = await posListOrders(token, q);
        const exact = res.orders.find(
          (o) =>
            o.number.toLowerCase() === q.toLowerCase() || o.id.toLowerCase() === q.toLowerCase(),
        );
        if (exact) {
          setMatches([exact]);
          selectBillForReturn(exact);
        } else if (res.orders.length === 1) {
          setMatches(res.orders);
          selectBillForReturn(res.orders[0]);
        } else if (res.orders.length > 1) {
          setMatches(res.orders);
          setSelectedBill(null);
        } else {
          setMatches([]);
          setSelectedBill(null);
          setError(`No bill found matching "${q}".`);
        }
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (status === 401) {
          onAuthError();
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to look up bill.");
      } finally {
        setSearching(false);
      }
    },
    [onAuthError, selectBillForReturn, token],
  );

  React.useEffect(() => {
    if (initialBillNumber) {
      setBillQuery(initialBillNumber);
      void lookupBill(initialBillNumber);
      onClearInitialBill?.();
    } else {
      inputRef.current?.focus();
    }
  }, [initialBillNumber, lookupBill, onClearInitialBill]);

  const totalRefundPaise = React.useMemo(() => {
    if (!selectedBill) return 0;
    return selectedBill.items.reduce((sum, it) => {
      const qty = returnQty[it.id] || 0;
      if (qty <= 0) return sum;
      const lineTotalWithTax = it.totalPaise + it.taxPaise;
      return sum + Math.round((lineTotalWithTax * qty) / Math.max(1, it.quantity));
    }, 0);
  }, [returnQty, selectedBill]);

  async function handleSubmitReturn() {
    if (!activeSession) {
      setError("Open a counter session before accepting a product return.");
      return;
    }
    if (!selectedBill || submitting) return;
    const items = Object.entries(returnQty)
      .filter(([, q]) => q > 0)
      .map(([orderItemId, quantity]) => ({ orderItemId, quantity }));

    if (items.length === 0) {
      setError("Select at least 1 unit to return.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await posReturnOrder(token, selectedBill.id, {
        items,
        refundMethod,
        reason: reason.trim() || "In-store return / exchange",
        ...(managerPin.trim() ? { managerPin: managerPin.trim() } : {}),
      });
      setManagerPin("");
      onStatusBanner({
        type: "ok",
        text: `Return processed for ${selectedBill.number} — Refund ${formatInr(res.refundValuePaise)} (${refundMethod}). Stock restocked & tracked on session.`,
      });
      onReturnSuccess();
      await lookupBill(selectedBill.number);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        onAuthError();
        return;
      }
      setError(err instanceof Error ? err.message : "Failed to process return.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <RotateCcw className="size-5 text-amber-600" />
          Product Return by Bill ID
        </h2>
        <p className="text-xs text-slate-500">
          Enter or scan the Bill ID printed on the receipt (e.g. POS-20261221-000017) to process item returns, restock inventory, and record refunds.
        </p>
      </div>

      {!activeSession && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-full bg-amber-200 text-amber-800 shrink-0">
              <Clock className="size-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-amber-950">Counter Session Required for Returns</p>
              <p className="text-[11px] text-amber-800">
                Open a counter session first so every product return &amp; cash refund is tracked under your profile and drawer.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSessionClick}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            Open Session
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void lookupBill(billQuery);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="size-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            ref={inputRef}
            value={billQuery}
            onChange={(e) => setBillQuery(e.target.value)}
            placeholder="Scan or enter Bill ID (e.g. POS-20261221-000017) or customer phone..."
            className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-sm font-medium focus:border-amber-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {searching ? "Finding..." : "Find Bill"}
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700 flex items-center gap-2">
          <AlertTriangle className="size-4 shrink-0" />
          {error}
        </div>
      )}

      {!selectedBill && matches.length > 1 && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-bold text-slate-700">
            Multiple bills matched — select the bill to return:
          </div>
          <div className="divide-y divide-slate-100">
            {matches.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => selectBillForReturn(b)}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">{b.number}</p>
                  <p className="text-[11px] text-slate-500">
                    {b.customer.name} ({b.customer.phone}) • {new Date(b.createdAt).toLocaleString("en-IN")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold text-slate-900">{formatInr(b.totalPaise)}</p>
                  <span className="text-[10px] font-semibold text-slate-500">{b.status}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {selectedBill && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">{selectedBill.number}</h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    selectedBill.status === "RETURNED"
                      ? "bg-red-100 text-red-700"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {selectedBill.status}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Customer: <strong>{selectedBill.customer.name}</strong> ({selectedBill.customer.phone}) •{" "}
                {new Date(selectedBill.createdAt).toLocaleString("en-IN")} •{" "}
                {selectedBill.terminal?.name || "Counter"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-slate-500">Original Bill Total</p>
              <p className="text-base font-black text-slate-900">{formatInr(selectedBill.totalPaise)}</p>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {selectedBill.status === "RETURNED" && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 flex items-center gap-2">
                <CheckCircle2 className="size-4 shrink-0 text-amber-600" />
                All items on this bill have already been returned.
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                  <tr>
                    <th className="py-2 text-left">Item</th>
                    <th className="py-2 text-right">Sold</th>
                    <th className="py-2 text-right">Returned</th>
                    <th className="py-2 text-right">Returnable</th>
                    <th className="py-2 text-right">Line Total (incl. GST)</th>
                    <th className="py-2 text-right">Return Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedBill.items.map((it) => {
                    const alreadyReturned = it.returnedQuantity ?? 0;
                    const returnable = Math.max(0, it.quantity - alreadyReturned);
                    const lineTotalWithTax = it.totalPaise + it.taxPaise;
                    return (
                      <tr key={it.id}>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold text-slate-900">{it.productName}</p>
                          <p className="text-[11px] text-slate-500">
                            {it.variantLabel} • {it.sku} • GST {it.taxRate}%
                          </p>
                        </td>
                        <td className="py-2.5 text-right font-semibold">{it.quantity}</td>
                        <td className="py-2.5 text-right text-slate-500">{alreadyReturned}</td>
                        <td className="py-2.5 text-right font-semibold text-slate-900">{returnable}</td>
                        <td className="py-2.5 text-right font-semibold">{formatInr(lineTotalWithTax)}</td>
                        <td className="py-2.5 text-right">
                          <input
                            type="number"
                            min={0}
                            max={returnable}
                            disabled={returnable === 0}
                            value={returnQty[it.id] ?? 0}
                            onChange={(e) => {
                              const v = Math.max(
                                0,
                                Math.min(returnable, Math.floor(Number(e.target.value) || 0)),
                              );
                              setReturnQty((prev) => ({ ...prev, [it.id]: v }));
                            }}
                            className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-right font-semibold disabled:bg-slate-100"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {selectedBill.status !== "RETURNED" && (
              <div className="grid md:grid-cols-4 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">
                    Refund Mode
                  </label>
                  <select
                    value={refundMethod}
                    onChange={(e) => setRefundMethod(e.target.value as "CASH" | "UPI" | "CARD")}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="CASH">Cash Refund (from Drawer)</option>
                    <option value="UPI">UPI Refund</option>
                    <option value="CARD">Card Refund</option>
                  </select>
                </div>
                <div className={isStaff ? "md:col-span-2" : "md:col-span-3"}>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">
                    Return Reason
                  </label>
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Reason for return / exchange"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                {isStaff && (
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">
                      Manager PIN (if set)
                    </label>
                    <input
                      type="password"
                      value={managerPin}
                      onChange={(e) => setManagerPin(e.target.value)}
                      placeholder="Override PIN"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                )}
              </div>
            )}

            {selectedBill.status !== "RETURNED" && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div>
                  <span className="text-xs text-slate-500">Refund Amount: </span>
                  <span className="text-lg font-black text-red-700">{formatInr(totalRefundPaise)}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {onStartExchange && (
                    <button
                      type="button"
                      onClick={() => onStartExchange(selectedBill.customer)}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
                    >
                      New Exchange Bill for Customer
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!activeSession || submitting || totalRefundPaise <= 0}
                    onClick={() => void handleSubmitReturn()}
                    className="rounded-xl bg-red-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-40"
                  >
                    {submitting ? "Processing Return..." : "Confirm Return & Restock"}
                  </button>
                </div>
              </div>
            )}

            {(selectedBill.returns?.length ?? 0) > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <h4 className="text-xs font-bold text-slate-700">Previous Returns on This Bill</h4>
                <div className="space-y-1.5">
                  {selectedBill.returns!.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-800">{r.reason}</span>
                        <span className="text-slate-500 ml-2">
                          ({r.refundMethod} • {new Date(r.createdAt).toLocaleString("en-IN")})
                        </span>
                      </div>
                      <span className="font-bold text-red-700">-{formatInr(r.refundPaise)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
