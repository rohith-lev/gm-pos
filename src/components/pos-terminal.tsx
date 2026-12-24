"use client";

import * as React from "react";
import {
  AlertTriangle,
  BarChart3,
  Barcode,
  Clock,
  CreditCard,
  LogOut,
  Menu,
  Minus,
  Package,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  ShoppingBag,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import {
  PosApiError,
  posCreateOrder,
  posEvaluatePricing,
  posListSessions,
  posLogin,
  posLookupCustomer,
  posLookupProducts,
  posMe,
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
import { useBarcodeScanner } from "@/lib/use-barcode-scanner";
import { PosBillsView } from "./pos-bills-view";
import { PosCustomersView } from "./pos-customers-view";
import { PosProductsView } from "./pos-products-view";
import { PosReportsView } from "./pos-reports-view";
import { PosReturnsView } from "./pos-returns-view";
import { PosSessionsView } from "./pos-sessions-view";
import { PosSetupView } from "./pos-setup-view";
import { ReceiptPrint, printThermalReceipt } from "./receipt-print";

type PosView =
  | "billing"
  | "customers"
  | "bills"
  | "returns"
  | "products"
  | "sessions"
  | "reports"
  | "setup";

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
  const [activeView, setActiveView] = React.useState<PosView>("billing");
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);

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

  // Receipt & Parked Bills
  const [lastOrder, setLastOrder] = React.useState<PosOrder | null>(null);
  const [parkedBills, setParkedBills] = React.useState<
    Array<{
      id: string;
      label: string;
      cart: CartLine[];
      customerPhone: string;
      customerName: string;
      foundCustomer: PosCustomer | null;
      couponCode: string;
      discountRupees: string;
      parkedAt: string;
    }>
  >([]);

  const scanInputRef = React.useRef<HTMLInputElement>(null);
  const phoneInputRef = React.useRef<HTMLInputElement>(null);
  const nameInputRef = React.useRef<HTMLInputElement>(null);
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
  const [scannerModalOpen, setScannerModalOpen] = React.useState(false);
  const [cashModalOpen, setCashModalOpen] = React.useState(false);
  const [cashTenderedInput, setCashTenderedInput] = React.useState("");
  const [returnLookupBillNumber, setReturnLookupBillNumber] = React.useState<string | null>(null);
  const cashTenderInputRef = React.useRef<HTMLInputElement>(null);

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
    Boolean(activeSession) &&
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

  const lookupAndAddCode = React.useCallback(
    async (rawCode: string) => {
      const q = rawCode.trim();
      if (!token || !q) return;
      setSearching(true);
      try {
        const data = await posLookupProducts(token, q);
        if (data.exactMatch && data.items[0]) {
          addItemToCart(data.items[0]);
          setScanQuery("");
          setSearchResults([]);
        } else {
          setSearchResults(data.items);
          if (data.items.length === 0) {
            setStatusBanner({ type: "err", text: `No product found matching "${q}".` });
          }
        }
      } catch (err) {
        handleApiFailure(err);
      } finally {
        setSearching(false);
      }
    },
    [token, addItemToCart],
  );

  const { scannerStatus, connectSerialScanner, enableHidMode, disconnectScanner } = useBarcodeScanner({
    enabled: Boolean(token && activeView === "billing" && activeSession),
    onScan: (code) => {
      void lookupAndAddCode(code);
    },
    onStatusNotice: (notice) => setStatusBanner(notice),
  });

  async function handleScanSubmit(e: React.FormEvent) {
    e.preventDefault();
    await lookupAndAddCode(scanQuery);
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
      if (phoneDigits.length < 10) {
        const msg = "Customer 10-digit mobile number is required (press F4).";
        setStatusBanner({ type: "err", text: msg });
        if (splitOpen) setSplitError(msg);
        phoneInputRef.current?.focus();
        return;
      }
      if (!customerName.trim()) {
        const msg = "Customer name is required (press F4).";
        setStatusBanner({ type: "err", text: msg });
        if (splitOpen) setSplitError(msg);
        nameInputRef.current?.focus();
        return;
      }

      setSubmitting(true);
      setStatusBanner(null);
      setSplitError(null);

      try {
        const res = await posCreateOrder(token, {
          items: cart.map((l) => ({ variantId: l.item.variantId, quantity: l.quantity })),
          customerPhone: customerPhone.trim(),
          customerName: customerName.trim(),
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
        setTimeout(() => printThermalReceipt(), 150);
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

  const openSplitModal = React.useCallback(() => {
    if (!canPay) return;
    if (customerPhone.replace(/\D/g, "").length < 10) {
      setStatusBanner({
        type: "err",
        text: "Customer 10-digit mobile number is required (press F4).",
      });
      phoneInputRef.current?.focus();
      return;
    }
    if (!customerName.trim()) {
      setStatusBanner({
        type: "err",
        text: "Customer name is required (press F4).",
      });
      nameInputRef.current?.focus();
      return;
    }
    setSplitCash(String((totals.totalPaise / 100).toFixed(2)));
    setSplitUpi("0");
    setSplitCard("0");
    setSplitRef("");
    setSplitError(null);
    setSplitOpen(true);
  }, [canPay, customerName, customerPhone, totals.totalPaise]);

  const openCashModal = React.useCallback(() => {
    if (!canPay) return;
    if (customerPhone.replace(/\D/g, "").length < 10) {
      setStatusBanner({
        type: "err",
        text: "Customer 10-digit mobile number is required (press F4).",
      });
      phoneInputRef.current?.focus();
      return;
    }
    if (!customerName.trim()) {
      setStatusBanner({
        type: "err",
        text: "Customer name is required (press F4).",
      });
      nameInputRef.current?.focus();
      return;
    }
    setCashTenderedInput((totals.totalPaise / 100).toFixed(2));
    setCashModalOpen(true);
    setTimeout(() => {
      cashTenderInputRef.current?.focus();
      cashTenderInputRef.current?.select();
    }, 40);
  }, [canPay, customerName, customerPhone, totals.totalPaise]);

  // Global Keyboard Shortcuts (F1-F10, Ctrl+P, Escape)
  React.useEffect(() => {
    if (!token) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (cashModalOpen) setCashModalOpen(false);
        else if (scannerModalOpen) setScannerModalOpen(false);
        else if (splitOpen) setSplitOpen(false);
        else if (mobileNavOpen) setMobileNavOpen(false);
        else if (searchResults.length > 0) setSearchResults([]);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        if (lastOrder) {
          e.preventDefault();
          printThermalReceipt();
        }
        return;
      }
      if (activeView !== "billing") return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "F1") {
        e.preventDefault();
        clearBill();
      } else if (e.key === "F2" || (!isTyping && !e.ctrlKey && !e.altKey && !e.metaKey && e.key.toLowerCase() === "f")) {
        e.preventDefault();
        scanInputRef.current?.focus();
        scanInputRef.current?.select();
        if (scannerStatus !== "connected") {
          setStatusBanner({
            type: "err",
            text: "Barcode scanner is not synced. Click Sync Scanner to connect a USB scanner, or type/scan in Keyboard-Wedge mode.",
          });
        }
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
        openCashModal();
      } else if (e.key === "F10") {
        e.preventDefault();
        if (canPay) {
          void submitBill([{ method: "UPI", amountPaise: totals.totalPaise }]);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [token, activeView, canPay, totals.totalPaise, lastOrder, cashModalOpen, scannerModalOpen, splitOpen, mobileNavOpen, searchResults.length, scannerStatus, clearBill, openCashModal, openSplitModal, submitBill]);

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
    setActiveView("billing");
    setMobileNavOpen(false);
    clearBill();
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

  const navItems: Array<{
    id: PosView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
    badge?: string;
  }> = [
    { id: "billing", label: "Billing Counter", icon: ShoppingBag, visible: true },
    { id: "customers", label: "Customers", icon: Users, visible: true },
    { id: "bills", label: "Billings & GST", icon: Receipt, visible: true },
    { id: "returns", label: "Product Returns", icon: RotateCcw, visible: true },
    { id: "products", label: "POS Products", icon: Package, visible: Boolean(employee.canManageProducts) },
    {
      id: "sessions",
      label: "Sessions / Close",
      icon: Clock,
      visible: true,
      badge: activeSession ? `${activeSession.totalBillsCount}` : "Open",
    },
    {
      id: "reports",
      label: "Sales Dashboard",
      icon: BarChart3,
      visible: Boolean(employee.canViewSalesReports),
    },
    {
      id: "setup",
      label: "POS Setup",
      icon: Settings,
      visible: employee.role === "OWNER",
    },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeView)?.label || "Billing Counter";

  return (
    <>
    <div className="min-h-screen flex bg-slate-100 text-slate-900 print:hidden">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden print:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 bg-[#101116] text-slate-200 flex flex-col border-r border-slate-800/80 transition-transform duration-200 lg:static lg:translate-x-0 print:hidden ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="px-4 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-black tracking-wide text-slate-950">
              GM POS
            </span>
            <div>
              <p className="text-xs font-bold text-white leading-tight">GM Garments</p>
              <p className="text-[10px] text-slate-400">Retail Billing</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden rounded p-1 text-slate-400 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveView(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors ${
                    isActive
                      ? "bg-amber-400 text-slate-950 shadow-sm"
                      : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="size-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isActive
                          ? "bg-slate-950/15 text-slate-950"
                          : activeSession
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-amber-400/20 text-amber-300"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
        </nav>

        <div className="p-3 border-t border-slate-800/80 space-y-2.5">
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-2.5">
            <p className="text-xs font-bold text-white truncate">{employee.name || employee.email}</p>
            <div className="mt-1 flex items-center justify-between">
              <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                {employee.role}
              </span>
              <span className="text-[10px] text-slate-400 truncate max-w-[110px]">
                {terminals.find((t) => t.id === activeTerminalId)?.name || "Counter"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20"
          >
            <LogOut className="size-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Context Bar */}
        <header className="bg-white border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="size-4" />
            </button>
            <h1 className="text-sm font-bold text-slate-900">{activeNavLabel}</h1>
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
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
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
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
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
              onClick={() => setScannerModalOpen(true)}
              title="Sync USB, Bluetooth HID, or Serial barcode scanner"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-semibold ${
                scannerStatus === "connected"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : scannerStatus === "disconnected"
                    ? "border-red-300 bg-red-50 text-red-700 hover:bg-red-100 animate-pulse"
                    : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Barcode className="size-3.5" />
              {scannerStatus === "connected"
                ? "Scanner Connected"
                : scannerStatus === "disconnected"
                  ? "Scanner Disconnected"
                  : "Sync Scanner"}
            </button>

            <button
              type="button"
              onClick={() => setActiveView("sessions")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-semibold ${
                activeSession
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
              }`}
            >
              <Clock className="size-3.5" />
              {activeSession ? `Session Open (${activeSession.totalBillsCount} bills)` : "Open Session"}
            </button>

            {lastOrder && (
              <>
                <button
                  type="button"
                  onClick={() => printThermalReceipt()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Printer className="size-3.5" /> Reprint (Ctrl+P)
                </button>
                {lastOrder.customer.phone.replace(/\D/g, "").length >= 10 && (
                  <button
                    type="button"
                    onClick={() => {
                      const digits = lastOrder.customer.phone.replace(/\D/g, "").slice(-10);
                      const itemsTxt = lastOrder.items
                        .map((i) => `• ${i.productName} (${i.variantLabel}) x${i.quantity} - ${formatInr(i.totalPaise + i.taxPaise)}`)
                        .join("\n");
                      const msg = `*${store?.legalName || "GM Garments"}*\nBill #: ${lastOrder.number}\nCustomer: ${lastOrder.customer.name}\n\n${itemsTxt}\n\nGST: ${formatInr(lastOrder.taxPaise)}\n*Total Paid: ${formatInr(lastOrder.totalPaise)}*\n\nThank you for shopping with us!`;
                      window.open(`https://wa.me/91${digits}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    WhatsApp Bill
                  </button>
                )}
              </>
            )}
          </div>
        </header>

        {scannerStatus === "disconnected" && (
          <div className="bg-red-600 text-white px-4 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 print:hidden">
            <span className="flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0" />
              Barcode scanner is not connected! Check the USB cable or reconnect your scanner.
            </span>
            <button
              type="button"
              onClick={() => setScannerModalOpen(true)}
              className="rounded-lg bg-white px-3 py-1 text-[11px] font-bold text-red-700 hover:bg-red-50"
            >
              Reconnect Scanner
            </button>
          </div>
        )}

        {/* Shortcut Strip (Billing Counter only) */}
        {activeView === "billing" && (
          <div className="bg-slate-900 text-slate-300 px-4 py-1 text-[11px] flex flex-wrap gap-x-4 gap-y-1 print:hidden">
            <span><strong className="text-amber-300">F1</strong> New Bill</span>
            <span><strong className="text-amber-300">F2</strong> Scan Barcode/SKU</span>
            <span><strong className="text-amber-300">F4</strong> Customer Phone</span>
            <span><strong className="text-amber-300">F6</strong> Discount</span>
            <span><strong className="text-amber-300">F8</strong> Split/Card Pay</span>
            <span><strong className="text-amber-300">F9</strong> Cash &amp; Print</span>
            <span><strong className="text-amber-300">F10</strong> UPI &amp; Print</span>
          </div>
        )}

      {statusBanner && (
        <div
          className={`px-4 py-2 text-xs font-semibold flex items-center justify-between print:hidden ${
            statusBanner.type === "ok"
              ? "bg-emerald-100 text-emerald-900 border-b border-emerald-200"
              : "bg-red-100 text-red-900 border-b border-red-200"
          }`}
        >
          <span>{statusBanner.text}</span>
          <div className="flex items-center gap-2">
            {statusBanner.type === "err" &&
              scannerStatus !== "connected" &&
              statusBanner.text.toLowerCase().includes("scanner") && (
                <button
                  type="button"
                  onClick={() => setScannerModalOpen(true)}
                  className="rounded-md bg-red-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-800"
                >
                  Sync Scanner
                </button>
              )}
            <button type="button" onClick={() => setStatusBanner(null)}>
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Split Grid (Billing Counter) */}
      {activeView === "billing" && !activeSession && (
        <main className="flex-1 flex items-center justify-center p-6 print:hidden">
          <div className="w-full max-w-md rounded-2xl border border-amber-300 bg-white p-6 text-center shadow-sm space-y-4">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <Clock className="size-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">Counter Session Required</h2>
              <p className="text-xs text-slate-600">
                Open a bill-based counter session before scanning items or starting a new bill.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setScannerModalOpen(true)}
              title="Sync USB, Bluetooth HID, or Serial barcode scanner"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-semibold ${
                scannerStatus === "connected"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : scannerStatus === "disconnected"
                    ? "border-red-300 bg-red-50 text-red-700 hover:bg-red-100 animate-pulse"
                    : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Barcode className="size-3.5" />
              {scannerStatus === "connected"
                ? "Scanner Connected"
                : scannerStatus === "disconnected"
                  ? "Scanner Disconnected"
                  : "Sync Scanner"}
            </button>

            <button
              type="button"
              onClick={() => setActiveView("sessions")}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              Open Counter Session
            </button>
          </div>
        </main>
      )}

      {activeView === "billing" && activeSession && (
      <main className="flex-1 grid lg:grid-cols-12 gap-4 p-4 print:hidden">
        {/* Left: Scan + Cart */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          <form onSubmit={handleScanSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Barcode className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <input
                ref={scanInputRef}
                data-pos-scan-input="true"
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
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const label = customerName.trim() || customerPhone.trim() || `Hold #${parkedBills.length + 1}`;
                      setParkedBills((prev) => [
                        {
                          id: newIdempotencyKey(),
                          label,
                          cart,
                          customerPhone,
                          customerName,
                          foundCustomer,
                          couponCode,
                          discountRupees,
                          parkedAt: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
                        },
                        ...prev,
                      ]);
                      clearBill();
                      setStatusBanner({ type: "ok", text: `Parked bill "${label}". Resume anytime from the top of the cart.` });
                    }}
                    className="text-xs font-semibold text-amber-700 hover:underline"
                  >
                    Park Bill
                  </button>
                  <button
                    type="button"
                    onClick={clearBill}
                    className="text-xs font-semibold text-red-600 hover:underline"
                  >
                    Clear (F1)
                  </button>
                </div>
              )}
            </div>

            {parkedBills.length > 0 && (
              <div className="px-4 py-2 border-b border-amber-200 bg-amber-50/70 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-amber-900">Parked:</span>
                {parkedBills.map((pb) => (
                  <button
                    key={pb.id}
                    type="button"
                    onClick={() => {
                      setCart(pb.cart);
                      setCustomerPhone(pb.customerPhone);
                      setCustomerName(pb.customerName);
                      setFoundCustomer(pb.foundCustomer);
                      setCouponCode(pb.couponCode);
                      setDiscountRupees(pb.discountRupees);
                      setParkedBills((prev) => prev.filter((x) => x.id !== pb.id));
                      idempotencyRef.current = newIdempotencyKey();
                      setStatusBanner({ type: "ok", text: `Resumed parked bill "${pb.label}".` });
                    }}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
                  >
                    {pb.label} ({pb.cart.reduce((s, l) => s + l.quantity, 0)}u • {pb.parkedAt})
                  </button>
                ))}
              </div>
            )}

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
          {/* Customer Lookup (Mandatory) */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <UserCheck className="size-3.5 text-amber-600" /> Customer (F4)
                <span className="text-red-600">*</span>
              </span>
              {foundCustomer ? (
                <span className="text-[10px] rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-800">
                  {foundCustomer.orderCount || 0} orders
                </span>
              ) : (
                (customerPhone.replace(/\D/g, "").length < 10 || !customerName.trim()) && (
                  <span className="text-[10px] rounded bg-red-50 border border-red-200 px-1.5 py-0.5 font-semibold text-red-700">
                    Required
                  </span>
                )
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
                placeholder="10-digit Mobile (Required)"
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
              ref={nameInputRef}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer Name (Required)"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-amber-500 focus:outline-none"
            />
            {(customerPhone.replace(/\D/g, "").length < 10 || !customerName.trim()) && (
              <p className="text-[11px] font-medium text-amber-700">
                Enter 10-digit mobile and customer name (F4) before billing.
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
                onClick={openCashModal}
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
      )}

      {activeView === "customers" && (
        <main className="flex-1 p-4 md:p-6 overflow-y-auto print:hidden">
          <PosCustomersView
            token={token}
            onSelectCustomer={(c) => {
              setFoundCustomer({
                id: c.id,
                name: c.name,
                phone: c.phone,
                email: c.email,
                orderCount: c.orderCount,
              });
              setCustomerPhone(c.phone || "");
              setCustomerName(c.name || "");
              setActiveView("billing");
              setStatusBanner({
                type: "ok",
                text: `Loaded customer ${c.name || c.phone} into current bill.`,
              });
            }}
          />
        </main>
      )}

      {activeView === "bills" && (
        <main className="flex-1 p-4 md:p-6 overflow-y-auto print:hidden">
          <PosBillsView
            token={token}
            isStaff={employee.role === "STAFF"}
            activeSession={activeSession}
            onOpenSessionClick={() => setActiveView("sessions")}
            onReturnSuccess={() => {
              void posListSessions(token)
                .then((s) => setActiveSession(s.activeSession))
                .catch(() => {});
            }}
            onPrintOrder={(ord) => {
              setLastOrder(ord);
              setTimeout(() => printThermalReceipt(), 100);
            }}
            onStoreUpdate={setStore}
          />
        </main>
      )}

      {activeView === "returns" && (
        <main className="flex-1 p-4 md:p-6 overflow-y-auto print:hidden">
          <PosReturnsView
            token={token}
            isStaff={employee.role === "STAFF"}
            activeSession={activeSession}
            onOpenSessionClick={() => setActiveView("sessions")}
            onReturnSuccess={() => {
              void posListSessions(token)
                .then((s) => setActiveSession(s.activeSession))
                .catch(() => {});
            }}
            onStartExchange={(cust) => {
              clearBill();
              setCustomerPhone(cust.phone === "Walk-in" ? "" : cust.phone);
              setCustomerName(cust.name || "");
              setActiveView("billing");
              setStatusBanner({
                type: "ok",
                text: `Exchange bill started for ${cust.name}. Scan replacement items.`,
              });
            }}
            initialBillNumber={returnLookupBillNumber}
            onClearInitialBill={() => setReturnLookupBillNumber(null)}
            onAuthError={() => {
              localStorage.removeItem(STORAGE_KEY);
              setToken(null);
              setEmployee(null);
            }}
            onStatusBanner={setStatusBanner}
          />
        </main>
      )}

      {activeView === "products" && employee.canManageProducts && (
        <main className="flex-1 p-4 md:p-6 overflow-y-auto print:hidden">
          <PosProductsView token={token} />
        </main>
      )}

      {activeView === "sessions" && (
        <main className="flex-1 p-4 md:p-6 overflow-y-auto print:hidden">
          <PosSessionsView
            token={token}
            isOwner={employee.role === "OWNER"}
            activeSession={activeSession}
            onSessionChange={setActiveSession}
            terminals={terminals}
            sections={sections}
            activeTerminalId={activeTerminalId}
            activeSectionId={activeSectionId}
          />
        </main>
      )}

      {activeView === "reports" && employee.canViewSalesReports && (
        <main className="flex-1 p-4 md:p-6 overflow-y-auto print:hidden">
          <PosReportsView token={token} />
        </main>
      )}

      {activeView === "setup" && employee.role === "OWNER" && (
        <main className="flex-1 p-4 md:p-6 overflow-y-auto print:hidden">
          <PosSetupView token={token} />
        </main>
      )}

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
                    if (recordedCash > 0) {
                      tenders.push({
                        method: "CASH",
                        amountPaise: recordedCash,
                        tenderedPaise: c,
                        changePaise: cashChange,
                      });
                    }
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

      </div>
    </div>
    {/* Cash Tender Modal (F9) */}
    {cashModalOpen && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
        <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Cash Tender (F9)</h3>
            <button
              type="button"
              onClick={() => setCashModalOpen(false)}
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
            >
              <X className="size-4" />
            </button>
          </div>
          {(() => {
            const tenderedPaise = Math.max(0, Math.round((Number(cashTenderedInput) || 0) * 100));
            const changePaise = Math.max(0, tenderedPaise - totals.totalPaise);
            const isShort = tenderedPaise < totals.totalPaise;
            return (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (isShort || submitting) return;
                  setCashModalOpen(false);
                  void submitBill([
                    {
                      method: "CASH",
                      amountPaise: totals.totalPaise,
                      tenderedPaise,
                      changePaise,
                    },
                  ]);
                }}
                className="p-5 space-y-4 text-xs"
              >
                <div className="rounded-xl bg-slate-900 text-white p-3.5 flex items-center justify-between">
                  <span className="text-slate-300 font-semibold">NET PAYABLE</span>
                  <span className="text-lg font-black text-amber-300">
                    {formatInr(totals.totalPaise)}
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Cash Tendered by Customer (₹)
                  </label>
                  <input
                    ref={cashTenderInputRef}
                    type="number"
                    min={0}
                    step="0.01"
                    value={cashTenderedInput}
                    onChange={(e) => setCashTenderedInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base font-black text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCashTenderedInput((totals.totalPaise / 100).toFixed(2))}
                    className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                  >
                    Exact
                  </button>
                  {[100, 200, 500, 1000, 2000].map((rupeesNote) => (
                    <button
                      key={rupeesNote}
                      type="button"
                      onClick={() => setCashTenderedInput(String(rupeesNote))}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50"
                    >
                      ₹{rupeesNote}
                    </button>
                  ))}
                </div>

                <div
                  className={`rounded-xl border p-3 flex items-center justify-between ${
                    isShort
                      ? "border-red-200 bg-red-50 text-red-700"
                      : "border-emerald-200 bg-emerald-50 text-emerald-900"
                  }`}
                >
                  <span className="font-bold">
                    {isShort ? "Short by" : "Change to Return"}
                  </span>
                  <span className="text-base font-black">
                    {isShort
                      ? formatInr(totals.totalPaise - tenderedPaise)
                      : formatInr(changePaise)}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isShort || submitting}
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
                >
                  {submitting ? "Completing Bill..." : "Complete Cash Bill & Print"}
                </button>
              </form>
            );
          })()}
        </div>
      </div>
    )}
    {/* Scanner Sync Modal (USB / Bluetooth HID + Serial) */}
    {scannerModalOpen && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
        <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Barcode className="size-4 text-amber-600" />
              Sync Barcode Scanner
            </h3>
            <button
              type="button"
              onClick={() => setScannerModalOpen(false)}
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="p-5 space-y-3">
            <p className="text-xs text-slate-600">
              Choose how your barcode scanner is connected to this counter PC:
            </p>
            <button
              type="button"
              onClick={() => {
                enableHidMode(false);
                setScannerModalOpen(false);
                setTimeout(() => scanInputRef.current?.focus(), 50);
              }}
              className="w-full text-left rounded-xl border-2 border-emerald-500 bg-emerald-50/70 p-3.5 hover:bg-emerald-50 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-900">
                  USB / Bluetooth Scanner (HID Keyboard Mode)
                </span>
                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  Recommended
                </span>
              </div>
              <p className="mt-1 text-[11px] text-emerald-800">
                For TVS desktop scanners, standard USB plug-and-play scanners, and Bluetooth HID scanners paired in OS Bluetooth settings.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setScannerModalOpen(false);
                void connectSerialScanner();
              }}
              className="w-full text-left rounded-xl border border-slate-200 bg-white p-3.5 hover:bg-slate-50 transition-colors"
            >
              <div className="text-xs font-bold text-slate-900">
                Serial / COM / Bluetooth SPP Port (Web Serial)
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                For scanners configured in Virtual COM / Serial Port mode (e.g. COM3, ttyUSB0, ttyACM0, or Bluetooth SPP).
              </p>
            </button>

            {scannerStatus === "connected" && (
              <button
                type="button"
                onClick={() => {
                  void disconnectScanner();
                  setScannerModalOpen(false);
                  setStatusBanner({
                    type: "err",
                    text: "Barcode scanner unsynced. Click Sync Scanner to reconnect.",
                  });
                }}
                className="w-full rounded-xl border border-red-200 bg-red-50 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                Unsync / Reset Scanner
              </button>
            )}
          </div>
        </div>
      </div>
    )}
    {/* Hidden 80mm Thermal Receipt */}
    <ReceiptPrint order={lastOrder} store={store} />
    </>
  );
}
