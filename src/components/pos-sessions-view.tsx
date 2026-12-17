"use client";

import * as React from "react";
import { Clock, Lock, Play } from "lucide-react";
import { posCloseSession, posListSessions, posOpenSession } from "@/lib/pos-api";
import type { PosSection, PosSession, PosTerminal } from "@/lib/types";

export function PosSessionsView({
  token,
  activeSession,
  onSessionChange,
  terminals,
  sections,
  activeTerminalId,
  activeSectionId,
}: {
  token: string;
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
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [lastClosed, setLastClosed] = React.useState<PosSession | null>(null);

  const loadSessions = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await posListSessions(token);
      onSessionChange(res.activeSession);
      setSessions(res.sessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sessions.");
    } finally {
      setLoading(false);
    }
  }, [token, onSessionChange]);

  React.useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function handleOpen() {
    const terminalId = activeTerminalId || terminals[0]?.id;
    if (!terminalId) {
      setError("Select a billing counter first.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await posOpenSession(token, {
        terminalId,
        ...(activeSectionId ? { sectionId: activeSectionId } : {}),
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
    setSaving(true);
    setError(null);
    try {
      const res = await posCloseSession(token, activeSession.id, note.trim() || undefined);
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

  return (
    <div className="space-y-5 text-xs">
      <div>
        <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Clock className="size-5 text-amber-600" />
          Counter Sessions (Bill-Based Open / Close)
        </h1>
        <p className="text-xs text-slate-500">
          Track shift openings and closings by bills issued, units sold, and bill number range.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-red-700 font-medium">
          {error}
        </div>
      )}

      {lastClosed && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 space-y-1.5">
          <p className="font-bold text-emerald-900">Session Closed Successfully</p>
          <p className="text-emerald-800">
            Counter: <strong>{lastClosed.terminalName}</strong> • Bills Issued:{" "}
            <strong>{lastClosed.totalBillsCount}</strong> • Units Sold:{" "}
            <strong>{lastClosed.totalUnitsSold}</strong> • Returns:{" "}
            <strong>{lastClosed.returnedBillsCount}</strong>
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

          <p className="font-mono text-[11px] text-slate-600">
            Bill Range: {activeSession.firstBillNumber || "No bills yet"} →{" "}
            {activeSession.lastBillNumber || "—"}
          </p>

          <div className="flex flex-wrap gap-2">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional closing note (e.g. Shift handover)"
              className="flex-1 min-w-52 rounded-xl border border-slate-300 bg-white px-3 py-2"
            />
            <button
              type="button"
              disabled={saving}
              onClick={handleClose}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2 font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Lock className="size-3.5" />
              {saving ? "Closing..." : "Close Counter Session"}
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-xs space-y-3">
          <div>
            <p className="text-sm font-bold text-slate-900">No Active Session Open</p>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Open a bill-based session on{" "}
              <strong>
                {terminals.find((t) => t.id === activeTerminalId)?.name ||
                  terminals[0]?.name ||
                  "selected counter"}
              </strong>{" "}
              {activeSectionId
                ? `(${sections.find((s) => s.id === activeSectionId)?.name || "Section"})`
                : ""}
              .
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional opening note (e.g. Morning counter)"
              className="flex-1 min-w-52 rounded-xl border border-slate-300 bg-white px-3 py-2"
            />
            <button
              type="button"
              disabled={saving}
              onClick={handleOpen}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Play className="size-3.5" />
              {saving ? "Opening..." : "Open Session"}
            </button>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 font-bold text-slate-700">
          Session History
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
                  <th className="py-2.5 px-3 text-center">Bills / Units</th>
                  <th className="py-2.5 px-4 text-right">Status</th>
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
                    <td className="py-3 px-3 text-center">
                      <span className="font-bold">{s.totalBillsCount}</span> bills •{" "}
                      {s.totalUnitsSold} units • {s.returnedBillsCount} ret
                    </td>
                    <td className="py-3 px-4 text-right">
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
    </div>
  );
}
