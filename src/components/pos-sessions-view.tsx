"use client";

import * as React from "react";
import { CheckCircle2, Clock, Lock, Play, Wallet } from "lucide-react";
import {
  posAcknowledgeSession,
  posAddSessionExpense,
  posCloseSession,
  posListSessions,
  posOpenSession,
} from "@/lib/pos-api";
import { formatInr, type PosSection, type PosSession, type PosTerminal } from "@/lib/types";

export function PosSessionsView({
  token,
  isOwner = false,
  activeSession,
  onSessionChange,
  terminals,
  sections,
  activeTerminalId,
  activeSectionId,
}: {
  token: string;
  isOwner?: boolean;
  activeSession: PosSession | null;
  onSessionChange: (session: PosSession | null) => void;
  terminals: PosTerminal[];
  sections: PosSection[];
  activeTerminalId: string;
  activeSectionId: string;
}) {
  const [sessions, setSessions] = React.useState<PosSession[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [ackingId, setAckingId] = React.useState<string | null>(null);
  const [openingCashRupees, setOpeningCashRupees] = React.useState("0");
  const [closingCashRupees, setClosingCashRupees] = React.useState("");
  const [expenseAmountRupees, setExpenseAmountRupees] = React.useState("");
  const [expenseReason, setExpenseReason] = React.useState("");
  const [addingExpense, setAddingExpense] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [lastClosed, setLastClosed] = React.useState<PosSession | null>(null);

  const onSessionChangeRef = React.useRef(onSessionChange);
  onSessionChangeRef.current = onSessionChange;

  const loadSessions = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await posListSessions(token);
      onSessionChangeRef.current(res.activeSession);
      setSessions(res.sessions);
      if (res.activeSession) {
        setClosingCashRupees((res.activeSession.expectedCashPaise / 100).toFixed(2));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sessions.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function handleOpen() {
    const terminalId = activeTerminalId || terminals[0]?.id;
    if (!terminalId) {
      setError("Select a billing counter first.");
      return;
    }
    const openingCashPaise = Math.max(0, Math.round((Number(openingCashRupees) || 0) * 100));
    setSaving(true);
    setError(null);
    try {
      const res = await posOpenSession(token, {
        terminalId,
        ...(activeSectionId ? { sectionId: activeSectionId } : {}),
        openingCashPaise,
        ...(note.trim() ? { openingNote: note.trim() } : {}),
      });
      onSessionChange(res.session);
      setLastClosed(null);
      setNote("");
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to open session.");
    } finally {
      setSaving(false);
    }
  }

  async function handleClose() {
    if (!activeSession) return;
    const closingCashPaise =
      closingCashRupees.trim() === ""
        ? activeSession.expectedCashPaise
        : Math.max(0, Math.round((Number(closingCashRupees) || 0) * 100));
    setSaving(true);
    setError(null);
    try {
      const res = await posCloseSession(token, activeSession.id, {
        closingCashPaise,
        ...(note.trim() ? { closingNote: note.trim() } : {}),
      });
      setLastClosed(res.session);
      onSessionChange(null);
      setNote("");
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to close session.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAcknowledge(sessionId: string) {
    setAckingId(sessionId);
    setError(null);
    try {
      await posAcknowledgeSession(token, sessionId);
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to acknowledge EOD session.");
    } finally {
      setAckingId(null);
    }
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSession) return;
    const amountPaise = Math.round((Number(expenseAmountRupees) || 0) * 100);
    if (amountPaise < 100) {
      setError("Enter a paid-out amount of at least ₹1.");
      return;
    }
    setAddingExpense(true);
    setError(null);
    try {
      await posAddSessionExpense(token, activeSession.id, {
        amountPaise,
        reason: expenseReason.trim(),
      });
      setExpenseAmountRupees("");
      setExpenseReason("");
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record drawer paid-out.");
    } finally {
      setAddingExpense(false);
    }
  }

  const enteredClosingPaise =
    closingCashRupees.trim() === ""
      ? (activeSession?.expectedCashPaise ?? 0)
      : Math.max(0, Math.round((Number(closingCashRupees) || 0) * 100));
  const liveVariancePaise = activeSession
    ? enteredClosingPaise - activeSession.expectedCashPaise
    : 0;

  return (
    <div className="space-y-5 text-xs">
      <div>
        <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Clock className="size-5 text-amber-600" />
          Counter Sessions &amp; Cash Drawer (EOD Open / Close)
        </h1>
        <p className="text-xs text-slate-500">
          Track opening cash float, live cash drawer balance, closing cash count, variance, and Admin EOD acknowledgement.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-red-700 font-medium">
          {error}
        </div>
      )}

      {lastClosed && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 space-y-1.5">
          <p className="font-bold text-emerald-900">Counter Session Closed — Pending Admin EOD Acknowledgement</p>
          <p className="text-emerald-800">
            Counter: <strong>{lastClosed.terminalName}</strong> • Bills:{" "}
            <strong>{lastClosed.totalBillsCount}</strong> • Opening Cash:{" "}
            <strong>{formatInr(lastClosed.openingCashPaise)}</strong> • Expected Cash:{" "}
            <strong>{formatInr(lastClosed.expectedCashPaise)}</strong> • Counted:{" "}
            <strong>{formatInr(lastClosed.closingCashPaise ?? 0)}</strong> • Variance:{" "}
            <strong>
              {(lastClosed.cashVariancePaise ?? 0) >= 0 ? "+" : "-"}
              {formatInr(Math.abs(lastClosed.cashVariancePaise ?? 0))}
            </strong>
          </p>
          <p className="font-mono text-[11px] text-emerald-800">
            Bill Range: {lastClosed.firstBillNumber || "—"} → {lastClosed.lastBillNumber || "—"}
          </p>
        </div>
      )}

      {activeSession ? (
        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 uppercase">
                Active Session Open
              </span>
              <h2 className="mt-1.5 text-base font-bold text-slate-900">
                {activeSession.terminalName} ({activeSession.terminalCode})
                {activeSession.sectionName ? ` • ${activeSession.sectionName}` : ""}
              </h2>
              <p className="text-[11px] text-slate-500">
                Opened {new Date(activeSession.openedAt).toLocaleString("en-IN")}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-2">
                <p className="text-[10px] text-slate-500">Bills</p>
                <p className="text-lg font-black text-slate-900">{activeSession.totalBillsCount}</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-2">
                <p className="text-[10px] text-slate-500">Units</p>
                <p className="text-lg font-black text-slate-900">{activeSession.totalUnitsSold}</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-2">
                <p className="text-[10px] text-slate-500">Returns</p>
                <p className="text-lg font-black text-amber-700">{activeSession.returnedBillsCount}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div>
              <p className="text-[10px] text-slate-500 font-semibold">Opening Float</p>
              <p className="text-sm font-black text-slate-900">{formatInr(activeSession.openingCashPaise)}</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500 font-semibold">Cash Sales (+)</p>
              <p className="text-sm font-black text-emerald-700">{formatInr(activeSession.cashSalesPaise)}</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500 font-semibold">Cash Refunds (-)</p>
              <p className="text-sm font-black text-red-700">{formatInr(activeSession.cashRefundsPaise)}</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500 font-semibold">Paid-Out (-)</p>
              <p className="text-sm font-black text-amber-700">{formatInr(activeSession.cashExpensesPaise ?? 0)}</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500 font-semibold">Expected Drawer Cash</p>
              <p className="text-sm font-black text-slate-900">{formatInr(activeSession.expectedCashPaise)}</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500 font-semibold">UPI / Card</p>
              <p className="text-sm font-bold text-indigo-700">
                {formatInr(activeSession.upiSalesPaise + activeSession.cardSalesPaise)}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleAddExpense}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3"
          >
            <span className="font-bold text-slate-700">Drawer Paid-Out / Expense:</span>
            <input
              type="number"
              min={1}
              step="0.01"
              required
              value={expenseAmountRupees}
              onChange={(e) => setExpenseAmountRupees(e.target.value)}
              placeholder="Amount (₹)"
              className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
            />
            <input
              required
              value={expenseReason}
              onChange={(e) => setExpenseReason(e.target.value)}
              placeholder="Reason (e.g. Alteration, Courier, Bags, Tea)"
              className="flex-1 min-w-44 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
            />
            <button
              type="submit"
              disabled={addingExpense}
              className="rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {addingExpense ? "Saving..." : "Record Paid-Out"}
            </button>
          </form>

          {(activeSession.expenses?.length ?? 0) > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] font-bold text-slate-600">Session Paid-Outs:</p>
              <div className="flex flex-wrap gap-2">
                {activeSession.expenses!.map((ex) => (
                  <span
                    key={ex.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px]"
                  >
                    <strong>-{formatInr(ex.amountPaise)}</strong> • {ex.reason}
                  </span>
                ))}
              </div>
            </div>
          )}

          <p className="font-mono text-[11px] text-slate-600">
            Bill Range: {activeSession.firstBillNumber || "No bills yet"} →{" "}
            {activeSession.lastBillNumber || "—"}
          </p>

          <div className="grid md:grid-cols-3 gap-3 items-end pt-2 border-t border-slate-200">
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">
                Actual Closing Cash Counted (₹)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={closingCashRupees}
                onChange={(e) => setClosingCashRupees(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
              />
              <p
                className={`mt-1 text-[11px] font-semibold ${
                  liveVariancePaise === 0
                    ? "text-emerald-700"
                    : liveVariancePaise > 0
                      ? "text-indigo-700"
                      : "text-red-700"
                }`}
              >
                {liveVariancePaise === 0
                  ? "Drawer Matched (₹0.00 variance)"
                  : liveVariancePaise > 0
                    ? `Excess Cash: +${formatInr(liveVariancePaise)}`
                    : `Short Cash: -${formatInr(Math.abs(liveVariancePaise))}`}
              </p>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">
                Closing Note (Optional)
              </label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Shift handover / cash variance note"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
              />
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleClose}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Lock className="size-3.5" />
              {saving ? "Closing..." : "Close Counter & Save EOD"}
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-xs space-y-3">
          <div>
            <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Wallet className="size-4 text-amber-600" />
              Open Counter Session &amp; Cash Drawer
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Counter:{" "}
              <strong>
                {terminals.find((t) => t.id === activeTerminalId)?.name ||
                  terminals[0]?.name ||
                  "selected counter"}
              </strong>{" "}
              {activeSectionId
                ? `(${sections.find((s) => s.id === activeSectionId)?.name || "Section"})`
                : ""}
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-3 items-end">
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">
                Opening Cash Float in Drawer (₹)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={openingCashRupees}
                onChange={(e) => setOpeningCashRupees(e.target.value)}
                placeholder="e.g. 1000"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">
                Opening Note (Optional)
              </label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Morning shift float"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
              />
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleOpen}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Play className="size-3.5" />
              {saving ? "Opening..." : "Open Session"}
            </button>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 font-bold text-slate-700">
          Session History &amp; EOD Cash Reconciliation
        </div>
        {loading ? (
          <p className="text-slate-400 py-8 text-center">Loading sessions...</p>
        ) : sessions.length === 0 ? (
          <p className="text-slate-400 py-8 text-center">No sessions recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500 bg-slate-50/50">
                <tr>
                  <th className="py-2.5 px-4">Employee &amp; Counter</th>
                  <th className="py-2.5 px-3">Opened / Closed</th>
                  <th className="py-2.5 px-3">Bill Range</th>
                  <th className="py-2.5 px-3 text-right">Opening</th>
                  <th className="py-2.5 px-3 text-right">Expected</th>
                  <th className="py-2.5 px-3 text-right">Closing</th>
                  <th className="py-2.5 px-3 text-right">Variance</th>
                  <th className="py-2.5 px-4 text-right">Status / Admin EOD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900">{s.employeeName || "Staff"}</p>
                      <p className="text-[11px] text-slate-500">
                        {s.terminalName} ({s.terminalCode})
                        {s.sectionName ? ` • ${s.sectionName}` : ""}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {s.totalBillsCount} bills • {s.totalUnitsSold} units • {s.returnedBillsCount} ret
                      </p>
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      <p>{new Date(s.openedAt).toLocaleString("en-IN")}</p>
                      {s.closedAt && (
                        <p className="text-[11px] text-slate-400">
                          Closed {new Date(s.closedAt).toLocaleString("en-IN")}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-600">
                      {s.firstBillNumber || "—"} → {s.lastBillNumber || "—"}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold">
                      {formatInr(s.openingCashPaise)}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold">
                      {formatInr(s.expectedCashPaise)}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold">
                      {s.closingCashPaise !== null ? formatInr(s.closingCashPaise) : "—"}
                    </td>
                    <td className="py-3 px-3 text-right font-bold">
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
                    <td className="py-3 px-4 text-right space-y-1">
                      <div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            s.status === "OPEN"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {s.status}
                        </span>
                      </div>
                      {s.status === "CLOSED" &&
                        (s.acknowledgedAt ? (
                          <p className="text-[10px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                            <CheckCircle2 className="size-3" />
                            Ack by {s.acknowledgedByName || "Owner"}
                          </p>
                        ) : isOwner ? (
                          <button
                            type="button"
                            disabled={ackingId === s.id}
                            onClick={() => void handleAcknowledge(s.id)}
                            className="rounded-lg bg-amber-500 px-2.5 py-1 text-[10px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                          >
                            {ackingId === s.id ? "Saving..." : "Acknowledge EOD"}
                          </button>
                        ) : (
                          <p className="text-[10px] text-amber-700 font-semibold">Pending Owner Ack</p>
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
