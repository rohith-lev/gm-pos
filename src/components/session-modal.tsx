"use client";

import * as React from "react";
import { Clock, Lock, Play, X } from "lucide-react";
import { posCloseSession, posListSessions, posOpenSession } from "@/lib/pos-api";
import type { PosSection, PosSession, PosTerminal } from "@/lib/types";

export function SessionModal({
  open,
  onClose,
  token,
  activeSession,
  onSessionChange,
  terminals,
  sections,
  activeTerminalId,
  activeSectionId,
}: {
  open: boolean;
  onClose: () => void;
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
    if (open) {
      setLastClosed(null);
      setNote("");
      void loadSessions();
    }
  }, [open, loadSessions]);

  if (!open) return null;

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
      <div className="w-full max-w-2xl max-h-[85vh] rounded-2xl bg-white shadow-xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Clock className="size-4 text-amber-600" />
            Bill-Based POS Session (Open / Close)
          </h2>
          <button type="button" onClick={onClose}>
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700 font-medium">
              {error}
            </div>
          )}

          {lastClosed && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 space-y-1.5">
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
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 uppercase">
                    Session Open
                  </span>
                  <p className="mt-1 font-bold text-slate-900">
                    {activeSession.terminalName} ({activeSession.terminalCode})
                    {activeSession.sectionName ? ` • ${activeSession.sectionName}` : ""}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Opened {new Date(activeSession.openedAt).toLocaleString("en-IN")}
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-lg bg-white border border-slate-200 px-3 py-1.5">
                    <p className="text-[10px] text-slate-500">Bills</p>
                    <p className="text-base font-black text-slate-900">{activeSession.totalBillsCount}</p>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200 px-3 py-1.5">
                    <p className="text-[10px] text-slate-500">Units</p>
                    <p className="text-base font-black text-slate-900">{activeSession.totalUnitsSold}</p>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200 px-3 py-1.5">
                    <p className="text-[10px] text-slate-500">Returns</p>
                    <p className="text-base font-black text-amber-700">{activeSession.returnedBillsCount}</p>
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
                  placeholder="Optional closing note (e.g. Handover to evening shift)"
                  className="flex-1 min-w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleClose}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Lock className="size-3.5" />
                  {saving ? "Closing..." : "Close Session"}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
              <div>
                <p className="font-bold text-slate-900">No Active Session Open</p>
                <p className="text-[11px] text-slate-600">
                  Open a bill-based session on{" "}
                  <strong>
                    {terminals.find((t) => t.id === activeTerminalId)?.name ||
                      terminals[0]?.name ||
                      "selected counter"}
                  </strong>{" "}
                  {activeSectionId
                    ? `(${sections.find((s) => s.id === activeSectionId)?.name || "Section"})`
                    : ""}{" "}
                  to group your bills cleanly.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional opening note (e.g. Morning shift)"
                  className="flex-1 min-w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleOpen}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  <Play className="size-3.5" />
                  {saving ? "Opening..." : "Open Session"}
                </button>
              </div>
            </div>
          )}

          <div>
            <h3 className="font-bold text-slate-700 mb-2">Recent Sessions</h3>
            {loading ? (
              <p className="text-slate-400 py-4 text-center">Loading sessions...</p>
            ) : sessions.length === 0 ? (
              <p className="text-slate-400 py-4 text-center">No sessions recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {sessions.map((s) => (
                  <div key={s.id} className="p-3 flex flex-wrap items-center justify-between gap-2 bg-white">
                    <div>
                      <p className="font-bold text-slate-900">
                        {s.employeeName || "Staff"} • {s.terminalName}
                        <span
                          className={`ml-2 rounded px-1.5 py-0.5 text-[10px] ${
                            s.status === "OPEN"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {s.status}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(s.openedAt).toLocaleString("en-IN")}
                        {s.closedAt ? ` → ${new Date(s.closedAt).toLocaleTimeString("en-IN")}` : ""}
                      </p>
                      {s.firstBillNumber && (
                        <p className="font-mono text-[10px] text-slate-500">
                          Bills: {s.firstBillNumber} → {s.lastBillNumber}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-slate-900">{s.totalBillsCount} bills</p>
                      <p className="text-[11px] text-slate-500">
                        {s.totalUnitsSold} units • {s.returnedBillsCount} returns
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
