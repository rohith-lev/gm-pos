"use client";

import * as React from "react";
import { KeyRound, Plus, Settings, Store, UserPlus, X } from "lucide-react";
import { posGetSetup, posRunSetupAction } from "@/lib/pos-api";
import type { PosSetupData } from "@/lib/types";

export function PosSetupView({ token }: { token: string }) {
  const [data, setData] = React.useState<PosSetupData | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [banner, setBanner] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Forms
  const [secName, setSecName] = React.useState("");
  const [secCode, setSecCode] = React.useState("");
  const [secFloor, setSecFloor] = React.useState("");

  const [termName, setTermName] = React.useState("");
  const [termCode, setTermCode] = React.useState("");
  const [termPrefix, setTermPrefix] = React.useState("POS");

  const [staffName, setStaffName] = React.useState("");
  const [staffEmail, setStaffEmail] = React.useState("");
  const [staffPhone, setStaffPhone] = React.useState("");
  const [staffRole, setStaffRole] = React.useState<"STAFF" | "MANAGER" | "OWNER">("STAFF");
  const [staffPassword, setStaffPassword] = React.useState("");

  const [overridePin, setOverridePin] = React.useState("");

  const [storeName, setStoreName] = React.useState("");
  const [storeAddress, setStoreAddress] = React.useState("");
  const [storePhone, setStorePhone] = React.useState("");
  const [storeGstin, setStoreGstin] = React.useState("");
  const [storeFooter, setStoreFooter] = React.useState("");

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await posGetSetup(token);
      setData(res);
      if (res.storeProfile) {
        setStoreName(res.storeProfile.legalName || "");
        setStoreAddress(res.storeProfile.addressLine || res.storeProfile.address || "");
        setStorePhone(res.storeProfile.phone || "");
        setStoreGstin(res.storeProfile.gstin || "");
        setStoreFooter(res.storeProfile.footerNote || "");
      }
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to load POS setup." });
    } finally {
      setLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function runAction(payload: Record<string, unknown>, okMsg: string, onSuccess?: () => void) {
    setBanner(null);
    try {
      await posRunSetupAction(token, payload);
      setBanner({ type: "ok", text: okMsg });
      onSuccess?.();
      await load();
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Action failed." });
    }
  }

  return (
    <div className="space-y-5 text-xs">
      <div>
        <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Settings className="size-5 text-amber-600" />
          POS Setup &amp; Staff Control (Admin Only)
        </h1>
        <p className="text-xs text-slate-500">
          Manage store sections, billing counters, POS cashiers, and Manager Override PIN independently of E-Commerce Admin.
        </p>
      </div>

      {banner && (
        <div
          className={`rounded-xl border px-4 py-2.5 font-semibold flex items-center justify-between ${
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

      {loading && !data ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-400">
          Loading POS configuration...
        </div>
      ) : data ? (
        <div className="grid lg:grid-cols-2 gap-4">
          {/* Sections */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <h2 className="font-bold text-slate-900">Store Sections</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  { action: "create_section", name: secName, code: secCode, floor: secFloor || null },
                  `Section "${secName}" added.`,
                  () => {
                    setSecName("");
                    setSecCode("");
                    setSecFloor("");
                  },
                );
              }}
              className="flex flex-wrap gap-2"
            >
              <input
                required
                value={secName}
                onChange={(e) => setSecName(e.target.value)}
                placeholder="Name (e.g. Ground Floor)"
                className="flex-1 min-w-36 rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <input
                required
                value={secCode}
                onChange={(e) => setSecCode(e.target.value.toUpperCase())}
                placeholder="Code"
                className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono uppercase"
              />
              <input
                value={secFloor}
                onChange={(e) => setSecFloor(e.target.value)}
                placeholder="Floor"
                className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-bold text-white"
              >
                <Plus className="size-3.5" /> Add
              </button>
            </form>
            <div className="divide-y divide-slate-100">
              {data.sections.map((s) => (
                <div key={s.id} className="py-2 flex justify-between">
                  <span className="font-semibold">{s.name}</span>
                  <span className="font-mono text-slate-500">{s.code}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Counters */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <h2 className="font-bold text-slate-900">Billing Counters</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  {
                    action: "create_terminal",
                    name: termName,
                    code: termCode,
                    invoicePrefix: termPrefix || "POS",
                  },
                  `Counter "${termName}" added.`,
                  () => {
                    setTermName("");
                    setTermCode("");
                  },
                );
              }}
              className="flex flex-wrap gap-2"
            >
              <input
                required
                value={termName}
                onChange={(e) => setTermName(e.target.value)}
                placeholder="Counter Name"
                className="flex-1 min-w-36 rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <input
                required
                value={termCode}
                onChange={(e) => setTermCode(e.target.value.toUpperCase())}
                placeholder="CNT-02"
                className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono uppercase"
              />
              <input
                value={termPrefix}
                onChange={(e) => setTermPrefix(e.target.value.toUpperCase())}
                placeholder="POS"
                className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono uppercase"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-bold text-white"
              >
                <Plus className="size-3.5" /> Add
              </button>
            </form>
            <div className="divide-y divide-slate-100">
              {data.terminals.map((t) => (
                <div key={t.id} className="py-2 flex justify-between">
                  <span className="font-semibold">
                    {t.name} <span className="text-slate-400">({t.invoicePrefix})</span>
                  </span>
                  <span className="font-mono text-slate-500">{t.code}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Shop Receipt & GSTIN Profile */}
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <h2 className="font-bold text-slate-900 flex items-center gap-1.5">
              <Store className="size-4 text-amber-600" /> Shop Receipt Header, GSTIN &amp; Policy Footer
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  {
                    action: "save_store_profile",
                    legalName: storeName,
                    addressLine: storeAddress,
                    phone: storePhone,
                    gstin: storeGstin || null,
                    footerNote: storeFooter || null,
                  },
                  "Shop receipt profile & GSTIN saved.",
                );
              }}
              className="grid sm:grid-cols-3 gap-2.5"
            >
              <input
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Shop Legal / Trade Name"
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <input
                required
                value={storePhone}
                onChange={(e) => setStorePhone(e.target.value)}
                placeholder="Shop Phone"
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <input
                value={storeGstin}
                onChange={(e) => setStoreGstin(e.target.value.toUpperCase())}
                placeholder="GSTIN (optional, e.g. 33AAAAA0000A1Z5)"
                className="rounded-lg border border-slate-300 px-3 py-1.5 uppercase"
              />
              <input
                required
                value={storeAddress}
                onChange={(e) => setStoreAddress(e.target.value)}
                placeholder="Shop Address"
                className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <input
                value={storeFooter}
                onChange={(e) => setStoreFooter(e.target.value)}
                placeholder="Receipt Footer / Exchange Policy"
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <div className="sm:col-span-3 flex justify-end">
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-1.5 font-bold text-white hover:bg-slate-800"
                >
                  Save Receipt Profile
                </button>
              </div>
            </form>
          </div>

          {/* POS Staff */}
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-slate-900 flex items-center gap-1.5">
                <UserPlus className="size-4 text-amber-600" /> POS Employees &amp; Cashier Logins
              </h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(
                    { action: "set_override_pin", pin: overridePin },
                    "Manager Override PIN updated.",
                    () => setOverridePin(""),
                  );
                }}
                className="flex items-center gap-2"
              >
                <KeyRound className="size-3.5 text-slate-500" />
                <input
                  required
                  type="password"
                  minLength={4}
                  value={overridePin}
                  onChange={(e) => setOverridePin(e.target.value)}
                  placeholder={data.hasOverridePin ? "Change Override PIN" : "Set Override PIN"}
                  className="w-40 rounded-lg border border-slate-300 px-2.5 py-1"
                />
                <button
                  type="submit"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1 font-semibold hover:bg-slate-100"
                >
                  Save PIN
                </button>
              </form>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  {
                    action: "create_staff",
                    name: staffName,
                    email: staffEmail,
                    phone: staffPhone || null,
                    role: staffRole,
                    password: staffPassword,
                  },
                  `Added ${staffRole} account for ${staffName}.`,
                  () => {
                    setStaffName("");
                    setStaffEmail("");
                    setStaffPhone("");
                    setStaffPassword("");
                  },
                );
              }}
              className="grid sm:grid-cols-6 gap-2"
            >
              <input
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Full Name"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <input
                required
                type="email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="Email"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <input
                value={staffPhone}
                onChange={(e) => setStaffPhone(e.target.value)}
                placeholder="Mobile (opt)"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <select
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as "STAFF" | "MANAGER" | "OWNER")}
                className="rounded-lg border border-slate-300 px-2 py-1.5"
              >
                <option value="STAFF">STAFF</option>
                <option value="MANAGER">MANAGER</option>
                <option value="OWNER">ADMIN (OWNER)</option>
              </select>
              <input
                required
                type="password"
                minLength={8}
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
                placeholder="Password (min 8)"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <button
                type="submit"
                className="rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-slate-950 hover:bg-amber-300"
              >
                + Add Staff
              </button>
            </form>

            <div className="divide-y divide-slate-100">
              {data.staff.map((st) => (
                <div key={st.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">
                      {st.name || st.email}{" "}
                      <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">{st.role}</span>
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {st.email} • {st._count.posBillsBilled} POS bills
                    </p>
                  </div>
                  {st.role !== "OWNER" && (
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(
                          { action: "toggle_staff", staffId: st.id, isActive: !st.isActive },
                          `${st.name || st.email} ${st.isActive ? "disabled" : "enabled"}.`,
                        )
                      }
                      className={`rounded-lg px-3 py-1 font-semibold ${
                        st.isActive
                          ? "border border-red-200 bg-red-50 text-red-700"
                          : "border border-emerald-200 bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {st.isActive ? "Disable" : "Enable"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
