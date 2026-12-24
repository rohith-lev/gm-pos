"use client";

import * as React from "react";
import { Printer, Receipt, RotateCcw, Search, X } from "lucide-react";
import { posListOrders, posReturnOrder } from "@/lib/pos-api";
import { formatInr, type PosOrder, type PosSession, type PosStoreInfo } from "@/lib/types";

export function PosBillsView({
  token,
  isStaff = false,
  activeSession,
  onOpenSessionClick,
  onReturnSuccess,
  onPrintOrder,
  onStoreUpdate,
}: {
  token: string;
  isStaff?: boolean;
  activeSession: PosSession | null;
  onOpenSessionClick: () => void;
  onReturnSuccess: () => void;
  onPrintOrder: (order: PosOrder) => void;
  onStoreUpdate: (store: PosStoreInfo) => void;
}) {
  const [query, setQuery] = React.useState("");
  const [orders, setOrders] = React.useState<PosOrder[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [banner, setBanner] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [returnTarget, setReturnTarget] = React.useState<PosOrder | null>(null);
  const [returnQuantities, setReturnQuantities] = React.useState<Record<string, number>>({});
  const [returnRefundMethod, setReturnRefundMethod] = React.useState<"CASH" | "UPI" | "CARD">("CASH");
  const [returnReason, setReturnReason] = React.useState("Size / Customer Exchange");
  const [returnPin, setReturnPin] = React.useState("");
  const [returning, setReturning] = React.useState(false);

  const onStoreUpdateRef = React.useRef(onStoreUpdate);
  onStoreUpdateRef.current = onStoreUpdate;

  const load = React.useCallback(
    async (q = "") => {
      setLoading(true);
      try {
        const res = await posListOrders(token, q);
        setOrders(res.orders);
        onStoreUpdateRef.current(res.store);
      } catch (err) {
        setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to load bills." });
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  React.useEffect(() => {
    void load("");
  }, [load]);

  async function handleProcessReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSession) {
      setBanner({
        type: "err",
        text: "Open a counter session before accepting a product return.",
      });
      return;
    }
    if (!returnTarget) return;
    const itemsToReturn = Object.entries(returnQuantities)
      .filter(([, qty]) => qty > 0)
      .map(([orderItemId, quantity]) => ({ orderItemId, quantity }));
    if (itemsToReturn.length === 0) {
      setBanner({ type: "err", text: "Select at least 1 item quantity to return." });
      return;
    }

    setReturning(true);
    setBanner(null);
    try {
      const res = await posReturnOrder(token, returnTarget.id, {
        items: itemsToReturn,
        refundMethod: returnRefundMethod,
        reason: returnReason.trim() || "In-store return",
        ...(returnPin.trim() ? { managerPin: returnPin.trim() } : {}),
      });
      setReturnPin("");
      setReturnTarget(null);
      setReturnQuantities({});
      setBanner({
        type: "ok",
        text: `Return processed (${formatInr(res.refundValuePaise)}). Shared stock restored & tracked on session.`,
      });
      onReturnSuccess();
      void load(query);
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Return failed." });
    } finally {
      setReturning(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Receipt className="size-5 text-amber-600" />
            Billings, GST Tracking &amp; Returns
          </h1>
          <p className="text-xs text-slate-500">
            View counter invoices, CGST/SGST tax breakdown, reprint 80mm bills, and process returns.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void load(query);
          }}
          className="flex gap-2"
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Invoice # or Phone..."
            className="w-64 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            <Search className="size-3.5" /> Search
          </button>
        </form>
      </div>

      {banner && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold flex items-center justify-between ${
            banner.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)}>
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {returnTarget && (
        <form
          onSubmit={handleProcessReturn}
          className="rounded-2xl border border-amber-300 bg-amber-50/70 p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900">
              Process Return for Bill {returnTarget.number}
            </h3>
            <button
              type="button"
              onClick={() => setReturnTarget(null)}
              className="text-slate-500 hover:text-slate-800 font-semibold"
            >
              Cancel
            </button>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {returnTarget.items.map((item) => {
              const returnable = Math.max(0, item.quantity - (item.returnedQuantity ?? 0));
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-slate-200"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{item.productName}</p>
                    <p className="text-[11px] text-slate-500">
                      {item.variantLabel} • Sold: {item.quantity} • Returnable: {returnable}
                    </p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={returnable}
                    disabled={returnable === 0}
                    value={returnQuantities[item.id] ?? 0}
                    onChange={(e) =>
                      setReturnQuantities((prev) => ({
                        ...prev,
                        [item.id]: Math.max(
                          0,
                          Math.min(returnable, Math.floor(Number(e.target.value) || 0)),
                        ),
                      }))
                    }
                    className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-center font-bold disabled:bg-slate-100"
                  />
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={returnRefundMethod}
              onChange={(e) => setReturnRefundMethod(e.target.value as "CASH" | "UPI" | "CARD")}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold"
            >
              <option value="CASH">Cash Refund</option>
              <option value="UPI">UPI Refund</option>
              <option value="CARD">Card Refund</option>
            </select>
            <input
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Return reason"
              required
              className="flex-1 min-w-48 rounded-lg border border-slate-300 px-3 py-2 bg-white"
            />
            {isStaff && (
              <input
                type="password"
                value={returnPin}
                onChange={(e) => setReturnPin(e.target.value)}
                placeholder="Manager PIN (if set)"
                className="w-36 rounded-lg border border-slate-300 px-3 py-2 bg-white"
              />
            )}
            <button
              type="submit"
              disabled={returning}
              className="rounded-lg bg-amber-500 px-4 py-2 font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {returning ? "Processing..." : "Confirm Return & Restock"}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Invoice &amp; Date</th>
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3">Counter / Staff</th>
                <th className="py-3 px-3">Payment</th>
                <th className="py-3 px-3 text-right">CGST + SGST</th>
                <th className="py-3 px-3 text-right">Grand Total</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    Loading bills...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    No POS bills found.
                  </td>
                </tr>
              ) : (
                orders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-mono font-bold text-slate-900">
                        {ord.number}
                        <span
                          className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-sans ${
                            ord.status === "RETURNED"
                              ? "bg-red-100 text-red-700"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {ord.status}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(ord.createdAt).toLocaleString("en-IN")}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-slate-800">{ord.customer.name}</p>
                      <p className="font-mono text-[11px] text-slate-500">{ord.customer.phone}</p>
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      <p>{ord.terminal?.name || "Counter"}</p>
                      <p className="text-[11px] text-slate-400">
                        {ord.billedBy?.name || "Staff"}
                        {ord.section ? ` • ${ord.section.name}` : ""}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        {ord.payments.map((p) => p.method || p.provider).join(" + ") || "PAID"}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-600">
                      {formatInr(ord.cgstPaise)} + {formatInr(ord.sgstPaise)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-slate-900">
                      {formatInr(ord.totalPaise)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPrintOrder(ord)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 hover:bg-slate-100"
                        >
                          <Printer className="size-3" /> Reprint
                        </button>
                        {ord.status !== "RETURNED" && (
                          <button
                            type="button"
                            onClick={() => {
                              if (!activeSession) {
                                setBanner({
                                  type: "err",
                                  text: "Open a counter session before accepting a product return.",
                                });
                                return;
                              }
                              setReturnTarget(ord);
                              setReturnQuantities({});
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-amber-900 hover:bg-amber-100"
                          >
                            <RotateCcw className="size-3" /> Return
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
