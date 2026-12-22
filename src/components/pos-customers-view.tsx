"use client";

import * as React from "react";
import { Search, UserCheck, Users } from "lucide-react";
import { posListCustomers } from "@/lib/pos-api";
import { formatInr, type PosCustomerListRow } from "@/lib/types";

export function PosCustomersView({
  token,
  onSelectCustomer,
}: {
  token: string;
  onSelectCustomer: (customer: PosCustomerListRow) => void;
}) {
  const [query, setQuery] = React.useState("");
  const [customers, setCustomers] = React.useState<PosCustomerListRow[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(
    async (q = "") => {
      setLoading(true);
      setError(null);
      try {
        const res = await posListCustomers(token, q);
        setCustomers(res.customers);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load customers.");
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  React.useEffect(() => {
    void load("");
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Users className="size-5 text-amber-600" />
            Customers &amp; Unified CRM
          </h1>
          <p className="text-xs text-slate-500">
            Search store &amp; online customers, view purchase history, and load them into a bill.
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
            placeholder="Search name, phone, or email..."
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

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-3">Mobile / Email</th>
                <th className="py-3 px-3 text-center">Orders</th>
                <th className="py-3 px-3 text-right">Total Spend</th>
                <th className="py-3 px-3">Last Visit</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    Loading customers...
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    No customers found.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900">{c.name}</td>
                    <td className="py-3 px-3 text-slate-600">
                      <p className="font-mono text-xs">{c.phone || "—"}</p>
                      {c.email && <p className="text-[11px] text-slate-400">{c.email}</p>}
                    </td>
                    <td className="py-3 px-3 text-center font-semibold">
                      {c.orderCount}
                      {(c.returnsCount ?? 0) > 0 && (
                        <span className="ml-1 text-[10px] font-bold text-red-700">
                          ({c.returnsCount} ret)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-slate-900">
                      {formatInr(c.totalSpentPaise)}
                      {(c.totalRefundedPaise ?? 0) > 0 && (
                        <p className="text-[10px] font-normal text-red-700">
                          Refunded: {formatInr(c.totalRefundedPaise!)}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-500">
                      {c.lastOrderAt ? new Date(c.lastOrderAt).toLocaleDateString("en-IN") : "—"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        disabled={!c.phone}
                        onClick={() => onSelectCustomer(c)}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-40"
                      >
                        <UserCheck className="size-3.5" /> Load into Bill
                      </button>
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
