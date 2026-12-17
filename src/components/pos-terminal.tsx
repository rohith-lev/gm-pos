"use client";

import * as React from "react";
import {
  BarChart3,
  Barcode,
  Clock,
  CreditCard,
  History,
  LogOut,
  Minus,
  Package,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import {
  PosApiError,
  posCreateOrder,
  posEvaluatePricing,
  posListOrders,
  posListSessions,
  posLogin,
  posLookupCustomer,
  posLookupProducts,
  posMe,
  posReturnOrder,
} from "@/lib/pos-api";
import {
  formatInr,
  type PosCustomer,
  type PosEmployee,
  type PosLookupItem,
  type PosOrder,
  type PosPaymentInput,
  type PosSection,
  type PosSession,
  type PosStoreInfo,
  type PosTerminal,
} from "@/lib/types";
import { PosProductsModal } from "./pos-products-modal";
import { PosReportsModal } from "./pos-reports-modal";
import { ReceiptPrint } from "./receipt-print";
import { SessionModal } from "./session-modal";

type CartLine = {
  item: PosLookupItem;
  quantity: number;
};

const STORAGE_KEY = "gm_pos_session_v1";

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pos_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function PosTerminal() {
  const [booting, setBooting] = React.useState(true);
  const [token, setToken] = React.useState<string | null>(null);
  const [employee, setEmployee] = React.useState<PosEmployee | null>(null);
  const [sections, setSections] = React.useState<PosSection[]>([]);
  const [terminals, setTerminals] = React.useState<PosTerminal[]>([]);
  const [activeSectionId, setActiveSectionId] = React.useState<string>("");
  const [activeTerminalId, setActiveTerminalId] = React.useState<string>("");
  const [store, setStore] = React.useState<PosStoreInfo | null>(null);
  const [activeSession, setActiveSession] = React.useState<PosSession | null>(null);
  const [sessionOpen, setSessionOpen] = React.useState(false);
  const [productsOpen, setProductsOpen] = React.useState(false);
  const [reportsOpen, setReportsOpen] = React.useState(false);

  // Login Form
  const [loginEmail, setLoginEmail] = React.useState("");
  const [loginPassword, setLoginPassword] = React.useState("");
  const [loginTerminalCode, setLoginTerminalCode] = React.useState("");
  const [loginError, setLoginError] = React.useState<string | null>(null);
  const [loggingIn, setLoggingIn] = React.useState(false);

  // Billing State
  const [scanQuery, setScanQuery] = React.useState("");
  const [searchResults, setSearchResults] = React.useState<PosLookupItem[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [cart, setCart] = React.useState<CartLine[]>([]);
  const [customerPhone, setCustomerPhone] = React.useState("");
  const [customerName, setCustomerName] = React.useState("");
  const [foundCustomer, setFoundCustomer] = React.useState<PosCustomer | null>(null);
  const [couponCode, setCouponCode] = React.useState("");
  const [discountRupees, setDiscountRupees] = React.useState("");
  const [managerPin, setManagerPin] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [statusBanner, setStatusBanner] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Split / Tender Payment Modal
  const [splitOpen, setSplitOpen] = React.useState(false);
  const [splitCash, setSplitCash] = React.useState("");
  const [splitUpi, setSplitUpi] = React.useState("");
  const [splitCard, setSplitCard] = React.useState("");
  const [splitRef, setSplitRef] = React.useState("");
  const [splitError, setSplitError] = React.useState<string | null>(null);

  // Receipt & History/Return Modal
  const [lastOrder, setLastOrder] = React.useState<PosOrder | null>(null);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [recentOrders, setRecentOrders] = React.useState<PosOrder[]>([]);
  const [historyQuery, setHistoryQuery] = React.useState("");
  const [returnTarget, setReturnTarget] = React.useState<PosOrder | null>(null);
  const [returnQuantities, setReturnQuantities] = React.useState<Record<string, number>>({});
  const [returnReason, setReturnReason] = React.useState("Size / Customer Exchange");
  const [returning, setReturning] = React.useState(false);

  const scanInputRef = React.useRef<HTMLInputElement>(null);
  const phoneInputRef = React.useRef<HTMLInputElement>(null);
  const discountInputRef = React.useRef<HTMLInputElement>(null);
  const idempotencyRef = React.useRef<string>(newIdempotencyKey());

  // Restore session on mount
  React.useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    if (!saved) {
      setBooting(false);
      return;
    }
    posMe(saved)
      .then((data) => {
        setToken(saved);
        setEmployee(data.employee);
        setSections(data.sections);
        setTerminals(data.terminals);
        setActiveSectionId(data.sectionId || data.sections[0]?.id || "");
        setActiveTerminalId(data.terminalId || data.terminals[0]?.id || "");
        setStore(data.store);
        setActiveSession(data.activeSession ?? null);
      })
      .catch(() => {
        localStorage.removeItem(STORAGE_KEY);
      })
      .finally(() => setBooting(false));
  }, []);

  const parsedDiscountRupees = Number(discountRupees);
  const extraDiscountPaise =
    Number.isFinite(parsedDiscountRupees) && parsedDiscountRupees > 0
      ? Math.round(parsedDiscountRupees * 100)
      : 0;
  const [serverTotals, setServerTotals] = React.useState<{
    grossSubtotalPaise: number;
    subtotalPaise: number;
    offerSavingsPaise: number;
    couponDiscountPaise: number;
    extraDiscountPaise: number;
    taxPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    totalPaise: number;
  } | null>(null);
  const [pricingStatus, setPricingStatus] = React.useState<"idle" | "loading" | "ready" | "error">("idle");
  const [pricingError, setPricingError] = React.useState<string | null>(null);
  const [couponError, setCouponError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!token || cart.length === 0) {
      setServerTotals(null);
      setPricingStatus("idle");
      setPricingError(null);
      setCouponError(null);
      return;
    }
    let cancelled = false;
    setPricingStatus("loading");
    setPricingError(null);

    const timer = setTimeout(() => {
      posEvaluatePricing(token, {
        items: cart.map((c) => ({ variantId: c.item.variantId, quantity: c.quantity })),
        ...(couponCode.trim() ? { couponCode: couponCode.trim().toUpperCase() } : {}),
        ...(customerPhone.replace(/\D/g, "").length >= 10 ? { customerPhone: customerPhone.trim() } : {}),
        ...(extraDiscountPaise > 0 ? { extraDiscountPaise } : {}),
      })
        .then((res) => {
          if (cancelled) return;
          setServerTotals({
            grossSubtotalPaise: res.grossSubtotalPaise,
            subtotalPaise: res.subtotalPaise,
            offerSavingsPaise: res.productSavingsPaise + res.comboSavingsPaise,
            couponDiscountPaise: res.couponDiscountPaise,
            extraDiscountPaise: res.extraDiscountPaise,
            taxPaise: res.taxPaise,
            cgstPaise: res.cgstPaise,
            sgstPaise: res.sgstPaise,
            totalPaise: res.totalPaise,
          });
          setCouponError(res.couponError);
          setPricingStatus("ready");
        })
        .catch((err) => {
          if (cancelled) return;
          if (err instanceof PosApiError && err.status === 401) {
            localStorage.removeItem(STORAGE_KEY);
            setToken(null);
            setEmployee(null);
            setLoginError("Session expired. Please sign in again.");
            return;
          }
          setServerTotals(null);
          setPricingStatus("error");
          setPricingError(
            err instanceof Error ? err.message : "Failed to calculate bill totals from server.",
          );
        });
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [token, cart, couponCode, customerPhone, extraDiscountPaise]);

  const totals = React.useMemo(() => {
    if (serverTotals) {
      return serverTotals;
    }
    const grossSubtotalPaise = cart.reduce((acc, c) => acc + c.item.pricePaise * c.quantity, 0);
    return {
      grossSubtotalPaise,
      subtotalPaise: grossSubtotalPaise,
      offerSavingsPaise: 0,
      couponDiscountPaise: 0,
      extraDiscountPaise,
      taxPaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      totalPaise: grossSubtotalPaise,
    };
  }, [serverTotals, cart, extraDiscountPaise]);

  const canPay =
    cart.length > 0 &&
    !submitting &&
    pricingStatus === "ready" &&
    totals.totalPaise >= 100;

  const clearBill = React.useCallback(() => {
    setCart([]);
    setCustomerPhone("");
    setCustomerName("");
    setFoundCustomer(null);
    setCouponCode("");
    setDiscountRupees("");
    setManagerPin("");
    setSearchResults([]);
    setScanQuery("");
    idempotencyRef.current = newIdempotencyKey();
    setTimeout(() => scanInputRef.current?.focus(), 50);
  }, []);

  const addItemToCart = React.useCallback((item: PosLookupItem) => {
    if (item.available <= 0) {
      setStatusBanner({ type: "err", text: `${item.productName} (${item.sku}) is out of stock.` });
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.item.variantId === item.variantId);
      if (idx >= 0) {
        const existing = prev[idx]!;
        if (existing.quantity >= item.available) {
          setStatusBanner({
            type: "err",
            text: `Max available stock (${item.available}) reached for ${item.sku}.`,
          });
          return prev;
        }
        const next = [...prev];
        next[idx] = { ...existing, quantity: existing.quantity + 1 };
        return next;
      }
      return [...prev, { item, quantity: 1 }];
    });
    setStatusBanner(null);
  }, []);

  const updateCartQty = (variantId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.item.variantId !== variantId) return line;
          const nextQty = line.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > line.item.available) {
            setStatusBanner({
              type: "err",
              text: `Only ${line.item.available} left in stock for ${line.item.sku}.`,
            });
            return line;
          }
          return { ...line, quantity: nextQty };
        })
        .filter((x): x is CartLine => Boolean(x)),
    );
  };

  async function handleScanSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !scanQuery.trim()) return;
    setSearching(true);
    try {
      const data = await posLookupProducts(token, scanQuery.trim());
      if (data.exactMatch && data.items[0]) {
        addItemToCart(data.items[0]);
        setScanQuery("");
        setSearchResults([]);
      } else {
        setSearchResults(data.items);
        if (data.items.length === 0) {
          setStatusBanner({ type: "err", text: `No product found matching "${scanQuery.trim()}".` });
        }
      }
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setSearching(false);
    }
  }

  async function handleCustomerLookup() {
    if (!token) return;
    const digits = customerPhone.replace(/\D/g, "");
    if (digits.length < 10) {
      setStatusBanner({
        type: "err",
        text: "Enter a valid 10-digit mobile number to look up or save a customer.",
      });
      return;
    }
    try {
      const res = await posLookupCustomer(token, customerPhone);
      if (res.found && res.customer) {
        setFoundCustomer(res.customer);
        setCustomerName(res.customer.name || "");
        setStatusBanner({
          type: "ok",
          text: `Loaded CRM profile: ${res.customer.name || res.phone} (${res.customer.orderCount || 0} prior orders)`,
        });
      } else {
        setFoundCustomer(null);
        setStatusBanner({
          type: "ok",
          text: `New store customer (${res.phone}) — enter name to save on checkout.`,
        });
      }
    } catch (err) {
      handleApiFailure(err);
    }
  }

  function handleApiFailure(err: unknown) {
    if (err instanceof PosApiError && err.status === 401) {
      localStorage.removeItem(STORAGE_KEY);
      setToken(null);
      setEmployee(null);
      setLoginError("Session expired. Please sign in again.");
      return;
    }
    const msg = err instanceof Error ? err.message : "Operation failed.";
    setStatusBanner({ type: "err", text: msg });
  }

  const submitBill = React.useCallback(
    async (payments: PosPaymentInput[]) => {
      if (!token || cart.length === 0 || submitting || pricingStatus !== "ready") return;
      const phoneDigits = customerPhone.replace(/\D/g, "");
      if (customerPhone.trim() && phoneDigits.length < 10) {
        const msg = "Customer mobile number must be at least 10 digits (or clear it for Walk-in).";
        setStatusBanner({ type: "err", text: msg });
        if (splitOpen) setSplitError(msg);
        return;
      }

      setSubmitting(true);
      setStatusBanner(null);
      setSplitError(null);

      try {
        const res = await posCreateOrder(token, {
          items: cart.map((l) => ({ variantId: l.item.variantId, quantity: l.quantity })),
          ...(phoneDigits.length >= 10
            ? { customerPhone: customerPhone.trim(), customerName: customerName.trim() || undefined }
            : {}),
          ...(activeSectionId ? { sectionId: activeSectionId } : {}),
          ...(activeTerminalId ? { terminalId: activeTerminalId } : {}),
          ...(couponCode.trim() ? { couponCode: couponCode.trim().toUpperCase() } : {}),
          ...(extraDiscountPaise > 0 ? { extraDiscountPaise } : {}),
          ...(managerPin.trim() ? { managerPin: managerPin.trim() } : {}),
          payments,
          idempotencyKey: idempotencyRef.current,
        });

        setLastOrder(res.order);
        setStore(res.store);
        setSplitOpen(false);
        setSplitRef("");
        clearBill();
        setStatusBanner({
          type: "ok",
          text: `Bill ${res.order.number} saved (${formatInr(res.order.totalPaise)}).`,
        });
        posListSessions(token)
          .then((s) => setActiveSession(s.activeSession))
          .catch(() => {});
        setTimeout(() => window.print(), 150);
      } catch (err) {
        if (err instanceof PosApiError && err.status === 401) {
          localStorage.removeItem(STORAGE_KEY);
          setToken(null);
          setEmployee(null);
          return;
        }
        const msg = err instanceof Error ? err.message : "Failed to complete bill.";
        setStatusBanner({ type: "err", text: msg });
        if (splitOpen) setSplitError(msg);
      } finally {
        setSubmitting(false);
      }
    },
    [
      token,
      cart,
      submitting,
      pricingStatus,
      customerPhone,
      customerName,
      activeSectionId,
      activeTerminalId,
      couponCode,
      extraDiscountPaise,
      managerPin,
      splitOpen,
      clearBill,
    ],
  );

  const openHistory = React.useCallback(
    async (q = "") => {
      if (!token) return;
      setHistoryOpen(true);
      try {
        const res = await posListOrders(token, q);
        setRecentOrders(res.orders);
        setStore(res.store);
      } catch (err) {
        handleApiFailure(err);
      }
    },
    [token],
  );

  const openSplitModal = React.useCallback(() => {
    if (!canPay) return;
    setSplitCash(String((totals.totalPaise / 100).toFixed(2)));
    setSplitUpi("0");
    setSplitCard("0");
    setSplitRef("");
    setSplitError(null);
    setSplitOpen(true);
  }, [canPay, totals.totalPaise]);

  // Global Keyboard Shortcuts (F1-F10, Ctrl+P, Escape)
  React.useEffect(() => {
    if (!token) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (splitOpen) setSplitOpen(false);
        else if (historyOpen) setHistoryOpen(false);
        else if (searchResults.length > 0) setSearchResults([]);
        return;
      }
      if (e.key === "F1") {
        e.preventDefault();
        clearBill();
      } else if (e.key === "F2") {
        e.preventDefault();
        scanInputRef.current?.focus();
        scanInputRef.current?.select();
      } else if (e.key === "F4") {
        e.preventDefault();
        phoneInputRef.current?.focus();
      } else if (e.key === "F6") {
        e.preventDefault();
        discountInputRef.current?.focus();
      } else if (e.key === "F8") {
        e.preventDefault();
        openSplitModal();
      } else if (e.key === "F9") {
        e.preventDefault();
        if (canPay) {
          void submitBill([{ method: "CASH", amountPaise: totals.totalPaise }]);
        }
      } else if (e.key === "F10") {
        e.preventDefault();
        if (canPay) {
          void submitBill([{ method: "UPI", amountPaise: totals.totalPaise }]);
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        if (lastOrder) {
          e.preventDefault();
          window.print();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [token, canPay, totals.totalPaise, lastOrder, splitOpen, historyOpen, searchResults.length, clearBill, openSplitModal, submitBill]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      const res = await posLogin({
        email: loginEmail,
        password: loginPassword,
        ...(loginTerminalCode.trim() ? { terminalCode: loginTerminalCode.trim() } : {}),
      });
      localStorage.setItem(STORAGE_KEY, res.token);
      setToken(res.token);
      setEmployee(res.employee);
      setSections(res.sections);
      setTerminals(res.terminals);
      setActiveSectionId(res.section?.id || res.sections[0]?.id || "");
      setActiveTerminalId(res.terminal?.id || res.terminals[0]?.id || "");
      setStore(res.store);
      setActiveSession(res.activeSession ?? null);
      setLoginPassword("");
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Invalid credentials.");
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem(STORAGE_KEY);
    setToken(null);
    setEmployee(null);
    clearBill();
  }

  async function handleProcessReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !returnTarget) return;
    const itemsToReturn = Object.entries(returnQuantities)
      .filter(([, qty]) => qty > 0)
      .map(([orderItemId, quantity]) => ({ orderItemId, quantity }));
    if (itemsToReturn.length === 0) {
      setStatusBanner({ type: "err", text: "Select at least 1 item quantity to return." });
      return;
    }

    setReturning(true);
    try {
      const res = await posReturnOrder(token, returnTarget.id, {
        items: itemsToReturn,
        reason: returnReason.trim() || "In-store return",
      });
      setReturnTarget(null);
      setReturnQuantities({});
      setStatusBanner({
        type: "ok",
        text: `Return processed (${formatInr(res.refundValuePaise)}). Shared stock restored.`,
      });
      void openHistory(historyQuery);
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setReturning(false);
    }
  }

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-white text-sm">
        Connecting to GM Garments POS...
      </div>
    );
  }

  if (!token || !employee) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-7 text-slate-100 shadow-2xl">
          <div className="mb-6 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-300">
              <ShoppingBag className="size-3.5" /> GM GARMENTS POS
            </span>
            <h1 className="mt-3 text-xl font-bold">Counter Employee Sign In</h1>
            <p className="mt-1 text-xs text-slate-400">
              Connected to live GM Garments inventory &amp; unified CRM
            </p>
          </div>

          {loginError && (
            <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Employee Email</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="staff@gmgarments.com"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Password</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Counter Code <span className="text-slate-500">(optional)</span>
              </label>
              <input
                type="text"
                value={loginTerminalCode}
                onChange={(e) => setLoginTerminalCode(e.target.value.toUpperCase())}
                placeholder="CNT-01"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm uppercase text-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full rounded-lg bg-amber-400 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
            >
              {loggingIn ? "Signing in..." : "Start Billing"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-100">
      {/* Top Bar */}
      <header className="bg-slate-950 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 print:hidden">
        <div className="flex items-center gap-3">
          <span className="rounded bg-amber-400 px-2 py-0.5 text-xs font-black text-slate-950">
            GM POS
          </span>
          <div className="text-xs">
            <span className="font-bold">{employee.name || employee.email}</span>
            <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-amber-300">
              {employee.role}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {terminals.length > 0 && (
            <select
              value={activeTerminalId}
              onChange={(e) => {
                const nextId = e.target.value;
                setActiveTerminalId(nextId);
                const matched = terminals.find((t) => t.id === nextId);
                if (matched?.defaultSectionId) {
                  setActiveSectionId(matched.defaultSectionId);
                }
              }}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
            >
              {terminals.map((t) => (
                <option key={t.id} value={t.id}>
                  Counter: {t.name}
                </option>
              ))}
            </select>
          )}

          {sections.length > 0 && (
            <select
              value={activeSectionId}
              onChange={(e) => setActiveSectionId(e.target.value)}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
            >
              <option value="">All Sections</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  Sec: {s.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setSessionOpen(true)}
            className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 ${
              activeSession
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                : "border-amber-400/40 bg-amber-400/15 text-amber-300 hover:bg-amber-400/25"
            }`}
          >
            <Clock className="size-3.5" />
            {activeSession ? `Session (${activeSession.totalBillsCount} bills)` : "Open Session"}
          </button>

          {employee.canManageProducts && (
            <button
              type="button"
              onClick={() => setProductsOpen(true)}
              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 hover:bg-slate-800"
            >
              <Package className="size-3.5 text-amber-300" /> Products
            </button>
          )}

          {employee.canViewSalesReports && (
            <button
              type="button"
              onClick={() => setReportsOpen(true)}
              className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-amber-300 hover:bg-amber-400/20"
            >
              <BarChart3 className="size-3.5" /> Sales &amp; Reports
            </button>
          )}

          <button
            type="button"
            onClick={() => openHistory("")}
            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 hover:bg-slate-800"
          >
            <History className="size-3.5" /> Bills / Returns
          </button>

          {lastOrder && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 hover:bg-slate-800"
            >
              <Printer className="size-3.5" /> Reprint (Ctrl+P)
            </button>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 rounded bg-red-500/20 px-2.5 py-1 text-red-300 hover:bg-red-500/30"
          >
            <LogOut className="size-3.5" /> Sign Out
          </button>
        </div>
      </header>

      {/* Shortcut Strip */}
      <div className="bg-slate-900 text-slate-300 px-4 py-1 text-[11px] flex flex-wrap gap-x-4 gap-y-1 print:hidden">
        <span><strong className="text-amber-300">F1</strong> New Bill</span>
        <span><strong className="text-amber-300">F2</strong> Scan Barcode/SKU</span>
        <span><strong className="text-amber-300">F4</strong> Customer Phone</span>
        <span><strong className="text-amber-300">F6</strong> Discount</span>
        <span><strong className="text-amber-300">F8</strong> Split/Card Pay</span>
        <span><strong className="text-amber-300">F9</strong> Cash &amp; Print</span>
        <span><strong className="text-amber-300">F10</strong> UPI &amp; Print</span>
      </div>

      {statusBanner && (
        <div
          className={`px-4 py-2 text-xs font-semibold flex items-center justify-between print:hidden ${
            statusBanner.type === "ok"
              ? "bg-emerald-100 text-emerald-900 border-b border-emerald-200"
              : "bg-red-100 text-red-900 border-b border-red-200"
          }`}
        >
          <span>{statusBanner.text}</span>
          <button type="button" onClick={() => setStatusBanner(null)}>
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Main Split Grid */}
      <main className="flex-1 grid lg:grid-cols-12 gap-4 p-4 print:hidden">
        {/* Left: Scan + Cart */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          <form onSubmit={handleScanSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Barcode className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <input
                ref={scanInputRef}
                autoFocus
                value={scanQuery}
                onChange={(e) => setScanQuery(e.target.value)}
                placeholder="Scan Barcode / SKU or type Product Name and press Enter (F2)..."
                className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-3 text-sm font-medium shadow-xs focus:border-amber-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {searching ? "..." : "Find"}
            </button>
          </form>

          {searchResults.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm max-h-56 overflow-y-auto divide-y divide-slate-100">
              {searchResults.map((item) => (
                <button
                  key={item.variantId}
                  type="button"
                  onClick={() => {
                    addItemToCart(item);
                    setSearchResults([]);
                    setScanQuery("");
                    scanInputRef.current?.focus();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 text-left text-xs hover:bg-amber-50 rounded-lg"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {item.productName}{" "}
                      <span className="font-normal text-slate-500">
                        ({item.size || "Std"} / {item.colorName || "Default"})
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      SKU: {item.sku} {item.barcode ? `• BC: ${item.barcode}` : ""}{" "}
                      {item.rackLocation ? `• Rack: ${item.rackLocation}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-slate-900">{formatInr(item.pricePaise)}</p>
                    <p className={`text-[10px] font-semibold ${item.available > 0 ? "text-emerald-700" : "text-red-600"}`}>
                      Avail: {item.available}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Cart Table */}
          <div className="flex-1 rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden flex flex-col">
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Current Bill ({cart.reduce((a, b) => a + b.quantity, 0)} units)
              </span>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={clearBill}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  Clear (F1)
                </button>
              )}
            </div>

            <div className="flex-1 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] text-slate-500 uppercase bg-slate-50/50">
                  <tr>
                    <th className="py-2.5 px-4">Item</th>
                    <th className="py-2.5 px-2 text-right">Rate</th>
                    <th className="py-2.5 px-2 text-center">Qty</th>
                    <th className="py-2.5 px-2 text-right">GST</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    <th className="py-2.5 px-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cart.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-16 text-center text-slate-400">
                        Scan a barcode or search SKU above to start billing.
                      </td>
                    </tr>
                  ) : (
                    cart.map(({ item, quantity }) => (
                      <tr key={item.variantId} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4">
                          <p className="font-bold text-slate-900">{item.productName}</p>
                          <p className="text-[11px] text-slate-500">
                            {item.size || "Std"} / {item.colorName || "-"} •{" "}
                            <span className="font-mono">{item.sku}</span>
                            {item.rackLocation && ` • Rack ${item.rackLocation}`}
                          </p>
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium">
                          {formatInr(item.pricePaise)}
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.variantId, -1)}
                              className="rounded border border-slate-300 p-1 hover:bg-slate-100"
                            >
                              <Minus className="size-3" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={item.available}
                              value={quantity}
                              onChange={(e) => {
                                const val = Math.floor(Number(e.target.value));
                                if (!Number.isFinite(val) || val <= 0) return;
                                const clamped = Math.min(item.available, val);
                                if (clamped !== quantity) {
                                  updateCartQty(item.variantId, clamped - quantity);
                                }
                              }}
                              className="w-10 rounded border border-slate-200 py-0.5 text-center font-bold focus:border-amber-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.variantId, 1)}
                              className="rounded border border-slate-300 p-1 hover:bg-slate-100"
                            >
                              <Plus className="size-3" />
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right text-slate-500">{item.gstRate}%</td>
                        <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                          {formatInr(item.pricePaise * quantity)}
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.variantId, -quantity)}
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="size-3.5" />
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

        {/* Right: Customer, Discounts & Payment */}
        <div className="lg:col-span-4 flex flex-col gap-3">
          {/* Customer Lookup */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <UserCheck className="size-3.5 text-amber-600" /> Customer (F4)
              </span>
              {foundCustomer && (
                <span className="text-[10px] rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-800">
                  {foundCustomer.orderCount || 0} orders
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <input
                ref={phoneInputRef}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleCustomerLookup();
                  }
                }}
                placeholder="10-digit Mobile (optional)"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-amber-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCustomerLookup}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50"
              >
                <Search className="size-3.5" />
              </button>
            </div>
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer Name (Walk-in if blank)"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-amber-500 focus:outline-none"
            />
            {customerPhone.trim().length > 0 && customerPhone.replace(/\D/g, "").length < 10 && (
              <p className="text-[11px] font-medium text-amber-700">
                Enter all 10 digits to link CRM customer (otherwise billed as Walk-in).
              </p>
            )}
          </div>

          {/* Discounts & Coupon */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
            <span className="text-xs font-bold text-slate-700 block">Discounts &amp; Coupon (F6)</span>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Coupon Code"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs uppercase focus:border-amber-500 focus:outline-none"
              />
              <input
                ref={discountInputRef}
                type="number"
                min={0}
                step="1"
                value={discountRupees}
                onChange={(e) => {
                  const val = e.target.value;
                  if (Number(val) < 0) return;
                  setDiscountRupees(val);
                }}
                placeholder="Extra Disc (₹)"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-amber-500 focus:outline-none"
              />
            </div>
            {couponError && (
              <p className="text-[11px] font-medium text-red-600">{couponError}</p>
            )}
            {extraDiscountPaise > 0 && !employee.canOverrideDiscount && (
              <input
                type="password"
                inputMode="numeric"
                value={managerPin}
                onChange={(e) => setManagerPin(e.target.value)}
                placeholder="Manager Override PIN (Required for discount)"
                className="w-full rounded-lg border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs focus:outline-none"
              />
            )}
          </div>

          {/* Totals & Payment Actions */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 mt-auto">
            {pricingError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-700">
                {pricingError}
              </div>
            )}
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Items Total</span>
                <span>{formatInr(totals.grossSubtotalPaise)}</span>
              </div>
              {totals.offerSavingsPaise > 0 && (
                <div className="flex justify-between font-medium text-emerald-700">
                  <span>Offer / Combo Savings</span>
                  <span>-{formatInr(totals.offerSavingsPaise)}</span>
                </div>
              )}
              {totals.couponDiscountPaise > 0 && (
                <div className="flex justify-between font-medium text-emerald-700">
                  <span>Coupon ({couponCode.trim().toUpperCase()})</span>
                  <span>-{formatInr(totals.couponDiscountPaise)}</span>
                </div>
              )}
              {totals.extraDiscountPaise > 0 && (
                <div className="flex justify-between font-medium text-emerald-700">
                  <span>Ad-hoc Discount</span>
                  <span>-{formatInr(totals.extraDiscountPaise)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-500">
                <span>GST (CGST + SGST)</span>
                <span>
                  {pricingStatus === "loading" ? "Calculating..." : formatInr(totals.taxPaise)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-lg font-black text-slate-900">
                <span>NET PAYABLE</span>
                <span>
                  {pricingStatus === "loading" ? "..." : formatInr(totals.totalPaise)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!canPay}
                onClick={() => submitBill([{ method: "CASH", amountPaise: totals.totalPaise }])}
                className="rounded-xl bg-emerald-600 py-3 px-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                Cash (F9)
              </button>
              <button
                type="button"
                disabled={!canPay}
                onClick={() => submitBill([{ method: "UPI", amountPaise: totals.totalPaise }])}
                className="rounded-xl bg-indigo-600 py-3 px-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-40"
              >
                UPI (F10)
              </button>
              <button
                type="button"
                disabled={!canPay}
                onClick={() => submitBill([{ method: "CARD", amountPaise: totals.totalPaise }])}
                className="rounded-xl bg-slate-900 py-3 px-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                Card
              </button>
            </div>

            <button
              type="button"
              disabled={!canPay}
              onClick={openSplitModal}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center gap-1.5"
            >
              <CreditCard className="size-3.5" /> Split Tender / Cash Change (F8)
            </button>
          </div>
        </div>
      </main>

      {/* Split / Cash Tender Payment Modal */}
      {splitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          {(() => {
            const c = Math.max(0, Math.round((Number(splitCash) || 0) * 100));
            const u = Math.max(0, Math.round((Number(splitUpi) || 0) * 100));
            const k = Math.max(0, Math.round((Number(splitCard) || 0) * 100));
            const nonCash = u + k;
            const totalTendered = c + u + k;
            const remaining = totals.totalPaise - totalTendered;
            const cashChange = totalTendered > totals.totalPaise && c >= totalTendered - totals.totalPaise
              ? totalTendered - totals.totalPaise
              : 0;
            const isNonCashOver = nonCash > totals.totalPaise;
            const canSubmitSplit = !submitting && !isNonCashOver && totalTendered >= totals.totalPaise && totalTendered > 0;

            return (
              <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">Split Tender / Cash Change</h2>
                  <button type="button" onClick={() => setSplitOpen(false)}>
                    <X className="size-4" />
                  </button>
                </div>

                {splitError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {splitError}
                  </div>
                )}

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="text-slate-500">Bill Total Due</p>
                    <p className="text-base font-black text-slate-900">{formatInr(totals.totalPaise)}</p>
                  </div>
                  <div className="text-right">
                    {remaining > 0 ? (
                      <>
                        <p className="text-amber-700 font-semibold">Remaining</p>
                        <p className="text-base font-black text-amber-700">{formatInr(remaining)}</p>
                      </>
                    ) : cashChange > 0 && !isNonCashOver ? (
                      <>
                        <p className="text-emerald-700 font-semibold">Cash Change Return</p>
                        <p className="text-base font-black text-emerald-700">{formatInr(cashChange)}</p>
                      </>
                    ) : isNonCashOver ? (
                      <>
                        <p className="text-red-600 font-semibold">UPI + Card Exceeds Bill</p>
                        <p className="text-sm font-black text-red-600">
                          +{formatInr(nonCash - totals.totalPaise)}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-emerald-700 font-semibold">Matched</p>
                        <p className="text-base font-black text-emerald-700">Exact</p>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSplitCash(String((totals.totalPaise / 100).toFixed(2)));
                      setSplitUpi("0");
                      setSplitCard("0");
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50"
                  >
                    Exact Cash
                  </button>
                  {[50000, 100000, 200000].map((denom) => (
                    <button
                      key={denom}
                      type="button"
                      onClick={() => {
                        setSplitCash(String((denom / 100).toFixed(2)));
                        setSplitUpi("0");
                        setSplitCard("0");
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50"
                    >
                      ₹{denom / 100} Note
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5 text-xs">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-slate-700">Cash (₹)</span>
                      <button
                        type="button"
                        onClick={() => {
                          const rem = Math.max(0, totals.totalPaise - u - k);
                          setSplitCash((rem / 100).toFixed(2));
                        }}
                        className="text-[11px] font-semibold text-amber-700 hover:underline"
                      >
                        Fill Remaining
                      </button>
                    </div>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={splitCash}
                      onChange={(e) => setSplitCash(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-slate-700">UPI (₹)</span>
                      <button
                        type="button"
                        onClick={() => {
                          const rem = Math.max(0, totals.totalPaise - c - k);
                          setSplitUpi((rem / 100).toFixed(2));
                        }}
                        className="text-[11px] font-semibold text-indigo-700 hover:underline"
                      >
                        Fill Remaining
                      </button>
                    </div>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={splitUpi}
                      onChange={(e) => setSplitUpi(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-slate-700">Card (₹)</span>
                      <button
                        type="button"
                        onClick={() => {
                          const rem = Math.max(0, totals.totalPaise - c - u);
                          setSplitCard((rem / 100).toFixed(2));
                        }}
                        className="text-[11px] font-semibold text-slate-700 hover:underline"
                      >
                        Fill Remaining
                      </button>
                    </div>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={splitCard}
                      onChange={(e) => setSplitCard(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                    />
                  </div>

                  {(u > 0 || k > 0) && (
                    <div>
                      <span className="font-semibold text-slate-700 block mb-1">
                        UPI / Card Ref # <span className="font-normal text-slate-400">(optional)</span>
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        value={splitRef}
                        onChange={(e) => setSplitRef(e.target.value)}
                        placeholder="UTR / Auth Code / Last 4 digits"
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!canSubmitSplit}
                  onClick={() => {
                    const tenders: PosPaymentInput[] = [];
                    const recordedCash = Math.max(0, c - cashChange);
                    if (recordedCash > 0) tenders.push({ method: "CASH", amountPaise: recordedCash });
                    if (u > 0) {
                      tenders.push({
                        method: "UPI",
                        amountPaise: u,
                        ...(splitRef.trim() ? { reference: splitRef.trim() } : {}),
                      });
                    }
                    if (k > 0) {
                      tenders.push({
                        method: "CARD",
                        amountPaise: k,
                        ...(splitRef.trim() ? { reference: splitRef.trim() } : {}),
                      });
                    }
                    if (tenders.length === 0) return;
                    void submitBill(tenders);
                  }}
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  {submitting ? "Completing Bill..." : "Complete Bill & Print"}
                </button>
              </div>
            );
          })()}
        </div>
      )}

      {/* Recent Bills & Returns Modal */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <div className="w-full max-w-3xl max-h-[85vh] rounded-2xl bg-white shadow-xl flex flex-col overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold">Recent POS Bills &amp; Returns</h2>
              <button type="button" onClick={() => setHistoryOpen(false)}>
                <X className="size-4" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 flex gap-2">
              <input
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                placeholder="Search Invoice # or Phone..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => openHistory(historyQuery)}
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-bold text-white"
              >
                Search
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {returnTarget ? (
                <form onSubmit={handleProcessReturn} className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/50 p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold">Return Items from {returnTarget.number}</h3>
                    <button type="button" onClick={() => setReturnTarget(null)} className="text-xs text-slate-500">
                      Cancel
                    </button>
                  </div>
                  <div className="space-y-2">
                    {returnTarget.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between text-xs bg-white p-2 rounded border border-slate-200">
                        <div>
                          <p className="font-semibold">{item.productName}</p>
                          <p className="text-[11px] text-slate-500">
                            {item.variantLabel} • Sold Qty: {item.quantity}
                          </p>
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={item.quantity}
                          value={returnQuantities[item.id] ?? 0}
                          onChange={(e) =>
                            setReturnQuantities((prev) => ({
                              ...prev,
                              [item.id]: Math.max(0, Math.min(item.quantity, Number(e.target.value) || 0)),
                            }))
                          }
                          className="w-16 rounded border border-slate-300 px-2 py-1 text-center"
                        />
                      </div>
                    ))}
                  </div>
                  <input
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    placeholder="Return reason"
                    required
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs bg-white"
                  />
                  <button
                    type="submit"
                    disabled={returning}
                    className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950"
                  >
                    {returning ? "Processing..." : "Confirm Return & Restock"}
                  </button>
                </form>
              ) : recentOrders.length === 0 ? (
                <p className="text-center py-10 text-xs text-slate-400">No recent POS bills found.</p>
              ) : (
                recentOrders.map((ord) => (
                  <div key={ord.id} className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-mono font-bold text-slate-900">
                        {ord.number}{" "}
                        <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-sans">
                          {ord.status}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {ord.customer.name} ({ord.customer.phone}) • Billed by{" "}
                        {ord.billedBy?.name || "Staff"} • {new Date(ord.createdAt).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{formatInr(ord.totalPaise)}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setLastOrder(ord);
                          setTimeout(() => window.print(), 100);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-50"
                      >
                        <Printer className="size-3" /> Reprint
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReturnTarget(ord);
                          setReturnQuantities({});
                        }}
                        className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-amber-900 hover:bg-amber-100"
                      >
                        <RotateCcw className="size-3" /> Return
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bill-Based Session Modal */}
      <SessionModal
        open={sessionOpen}
        onClose={() => setSessionOpen(false)}
        token={token}
        activeSession={activeSession}
        onSessionChange={setActiveSession}
        terminals={terminals}
        sections={sections}
        activeTerminalId={activeTerminalId}
        activeSectionId={activeSectionId}
      />

      {/* Role-Gated Products Add/Edit Modal */}
      {employee.canManageProducts && (
        <PosProductsModal
          open={productsOpen}
          onClose={() => setProductsOpen(false)}
          token={token}
        />
      )}

      {/* Owner-Only Sales Dashboard & Reports Modal */}
      {employee.canViewSalesReports && (
        <PosReportsModal
          open={reportsOpen}
          onClose={() => setReportsOpen(false)}
          token={token}
        />
      )}

      {/* Hidden 80mm Thermal Receipt */}
      <ReceiptPrint order={lastOrder} store={store} />
    </div>
  );
}
