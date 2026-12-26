"use client";

import * as React from "react";
import JsBarcode from "jsbarcode";
import { Package, Plus, Printer, Save, Search, Trash2, X } from "lucide-react";
import {
  posCreateProduct,
  posDeleteProduct,
  posListManagedProducts,
  posUpdateProduct,
} from "@/lib/pos-api";
import { formatInr, type PosManagedProduct } from "@/lib/types";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildBarcodeSvg(code: string): string {
  if (typeof document === "undefined") return "";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  try {
    JsBarcode(svg, code, {
      format: "CODE128",
      width: 1.35,
      height: 22,
      displayValue: true,
      fontSize: 8.5,
      fontOptions: "bold",
      margin: 0,
      background: "#ffffff",
      lineColor: "#000000",
    });
    svg.style.width = "100%";
    svg.style.maxHeight = "9.5mm";
    svg.style.display = "block";
    return svg.outerHTML;
  } catch {
    return `<div style="font-family:monospace;font-size:10px;font-weight:700;text-align:center;">${escapeHtml(code)}</div>`;
  }
}

function printBarcodeTags(entries: Array<{ product: PosManagedProduct; copies: number }>) {
  const tagsHtml: string[] = [];
  for (const { product: p, copies } of entries) {
    const count = Math.max(0, Math.min(500, Math.floor(copies)));
    if (count === 0) continue;
    const code = (p.barcode || p.sku).trim();
    const variant = [p.size, p.colorName].filter(Boolean).join(" / ");
    const svgHtml = buildBarcodeSvg(code);
    for (let i = 0; i < count; i++) {
      tagsHtml.push(`<div class="tag">
        <div class="head">
          <div class="head-top">
            <div class="title">${escapeHtml(p.name)}</div>
            <div class="brand">GM GARMENTS</div>
          </div>
          <div class="meta">${escapeHtml(variant || p.categoryName)} • ${escapeHtml(p.sku)}</div>
        </div>
        <div class="barcode-wrap">${svgHtml}</div>
        <div class="price">
          <span class="mrp">MRP ${escapeHtml(formatInr(p.mrpPaise))}</span>
          <span>${escapeHtml(formatInr(p.pricePaise))}</span>
        </div>
      </div>`);
    }
  }
  if (tagsHtml.length === 0) return;

  const existing = document.getElementById("pos-tag-iframe");
  if (existing) existing.remove();
  const iframe = document.createElement("iframe");
  iframe.id = "pos-tag-iframe";
  iframe.style.position = "fixed";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }

  doc.open();
  doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8" /><title>Barcode Tags</title>
<style>
  @page { size: 50mm 28mm; margin: 0; }
  * { box-sizing: border-box; -webkit-font-smoothing: none; }
  html, body { margin: 0; padding: 0; width: 50mm; font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .tag {
    width: 48mm;
    height: 25.5mm;
    max-height: 25.5mm;
    overflow: hidden;
    margin: 0 auto;
    padding: 1mm 1.5mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    break-inside: avoid;
    page-break-inside: avoid;
    page-break-after: always;
    break-after: page;
  }
  .tag:last-child { page-break-after: auto; break-after: auto; }
  .head-top { display: flex; align-items: baseline; justify-content: space-between; gap: 4px; }
  .title { font-size: 8.5px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1; min-width: 0; }
  .brand { font-size: 7px; font-weight: 900; letter-spacing: 0.3px; white-space: nowrap; flex-shrink: 0; text-transform: uppercase; }
  .meta { font-size: 7px; font-weight: 600; color: #111; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .barcode-wrap { width: 100%; display: flex; justify-content: center; align-items: center; overflow: hidden; }
  .price { display: flex; justify-content: space-between; font-size: 9px; font-weight: 800; }
  .mrp { text-decoration: line-through; color: #444; font-weight: 600; }
</style></head><body>${tagsHtml.join("")}</body></html>`);
  doc.close();

  const win = iframe.contentWindow;
  if (!win) {
    iframe.remove();
    return;
  }
  win.addEventListener("afterprint", () => setTimeout(() => iframe.remove(), 400), { once: true });
  win.focus();
  win.print();
}

export function PosProductsView({ token }: { token: string }) {
  const [query, setQuery] = React.useState("");
  const [products, setProducts] = React.useState<PosManagedProduct[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [lowStockOnly, setLowStockOnly] = React.useState(false);
  const [showBulkPrint, setShowBulkPrint] = React.useState(false);
  const [bulkFromDate, setBulkFromDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [bulkToDate, setBulkToDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [bulkCopyMode, setBulkCopyMode] = React.useState<"one" | "stock" | "custom">("stock");
  const [bulkCustomCopies, setBulkCustomCopies] = React.useState("1");
  const [selectedIds, setSelectedIds] = React.useState<Record<string, boolean>>({});
  const [banner, setBanner] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [showAdd, setShowAdd] = React.useState(false);

  // Add form
  const [newName, setNewName] = React.useState("");
  const [newSku, setNewSku] = React.useState("");
  const [newBarcode, setNewBarcode] = React.useState("");
  const [newCategory, setNewCategory] = React.useState("General");
  const [newSize, setNewSize] = React.useState("");
  const [newColor, setNewColor] = React.useState("");
  const [newMrp, setNewMrp] = React.useState("");
  const [newPrice, setNewPrice] = React.useState("");
  const [newGst, setNewGst] = React.useState("5");
  const [newHsn, setNewHsn] = React.useState("61091000");
  const [newStock, setNewStock] = React.useState("0");
  const [newRack, setNewRack] = React.useState("");
  const [creating, setCreating] = React.useState(false);

  const [edits, setEdits] = React.useState<
    Record<
      string,
      {
        name: string;
        priceRupees: string;
        mrpRupees: string;
        stock: string;
        gstRate: string;
        hsnCode: string;
        barcode: string;
        rackLocation: string;
      }
    >
  >({});

  const loadProducts = React.useCallback(
    async (q = "") => {
      setLoading(true);
      try {
        const res = await posListManagedProducts(token, q);
        setProducts(res.products);
        const nextEdits: typeof edits = {};
        for (const p of res.products) {
          nextEdits[p.id] = {
            name: p.name,
            priceRupees: String(p.pricePaise / 100),
            mrpRupees: String(p.mrpPaise / 100),
            stock: String(p.stock),
            gstRate: String(p.gstRate),
            hsnCode: p.hsnCode || "61091000",
            barcode: p.barcode || "",
            rackLocation: p.rackLocation || "",
          };
        }
        setEdits(nextEdits);
      } catch (err) {
        setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to load POS products." });
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  React.useEffect(() => {
    void loadProducts("");
  }, [loadProducts]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const mrpPaise = Math.round((Number(newMrp) || 0) * 100);
    const pricePaise = Math.round((Number(newPrice) || 0) * 100);
    const stock = Math.max(0, Math.floor(Number(newStock) || 0));
    if (newName.trim().length < 2) {
      setBanner({ type: "err", text: "Product name must be at least 2 characters." });
      return;
    }
    if (pricePaise < 100 || mrpPaise < pricePaise) {
      setBanner({ type: "err", text: "Selling price must be >= ₹1 and MRP >= Selling price." });
      return;
    }

    setCreating(true);
    setBanner(null);
    try {
      const res = await posCreateProduct(token, {
        name: newName.trim(),
        ...(newSku.trim() ? { sku: newSku.trim().toUpperCase() } : {}),
        ...(newBarcode.trim() ? { barcode: newBarcode.trim() } : {}),
        categoryName: newCategory.trim() || "General",
        ...(newSize.trim() ? { size: newSize.trim() } : {}),
        ...(newColor.trim() ? { colorName: newColor.trim() } : {}),
        mrpPaise,
        pricePaise,
        gstRate: Math.max(0, Math.min(28, Number(newGst) || 0)),
        hsnCode: newHsn.trim() || "61091000",
        stock,
        ...(newRack.trim() ? { rackLocation: newRack.trim() } : {}),
      });
      setBanner({ type: "ok", text: `Added POS item "${res.product.name}" (${res.product.sku}).` });
      setNewName("");
      setNewSku("");
      setNewBarcode("");
      setNewSize("");
      setNewColor("");
      setNewMrp("");
      setNewPrice("");
      setNewStock("0");
      setNewRack("");
      setShowAdd(false);
      await loadProducts(query);
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to add POS item." });
    } finally {
      setCreating(false);
    }
  }

  async function saveItem(id: string) {
    const d = edits[id];
    if (!d) return;
    const pricePaise = Math.round((Number(d.priceRupees) || 0) * 100);
    const mrpPaise = Math.round((Number(d.mrpRupees) || 0) * 100);
    const stock = Math.floor(Number(d.stock));
    if (d.name.trim().length < 2) {
      setBanner({ type: "err", text: "Product name must be at least 2 characters." });
      return;
    }
    if (pricePaise < 100) {
      setBanner({ type: "err", text: "Selling price must be at least ₹1." });
      return;
    }
    if (mrpPaise < pricePaise) {
      setBanner({ type: "err", text: "MRP cannot be less than Selling Price." });
      return;
    }
    if (!Number.isFinite(stock) || stock < 0) {
      setBanner({ type: "err", text: "Stock must be 0 or more." });
      return;
    }

    setSavingId(id);
    setBanner(null);
    try {
      await posUpdateProduct(token, id, {
        name: d.name.trim(),
        pricePaise,
        mrpPaise,
        stock,
        gstRate: Math.max(0, Math.min(28, Number(d.gstRate) || 0)),
        hsnCode: d.hsnCode.trim() || "61091000",
        barcode: d.barcode.trim() || null,
        rackLocation: d.rackLocation.trim() || null,
      });
      setBanner({ type: "ok", text: `Updated "${d.name.trim()}".` });
      void loadProducts(query);
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to update POS item." });
    } finally {
      setSavingId(null);
    }
  }

  async function deleteItem(p: PosManagedProduct) {
    if (!window.confirm(`Delete "${p.name}" (${p.sku})? This cannot be undone.`)) {
      return;
    }
    setDeletingId(p.id);
    setBanner(null);
    try {
      await posDeleteProduct(token, p.id);
      setBanner({ type: "ok", text: `Deleted "${p.name}" (${p.sku}).` });
      await loadProducts(query);
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to delete product." });
    } finally {
      setDeletingId(null);
    }
  }

  const visibleProducts = React.useMemo(() => {
    return products.filter((p) => {
      if (lowStockOnly && p.stock > 5) return false;
      if (showBulkPrint && (bulkFromDate || bulkToDate) && p.createdAt) {
        const dStr = p.createdAt.slice(0, 10);
        if (bulkFromDate && dStr < bulkFromDate) return false;
        if (bulkToDate && dStr > bulkToDate) return false;
      }
      return true;
    });
  }, [bulkFromDate, bulkToDate, lowStockOnly, products, showBulkPrint]);

  const bulkSelectedProducts = React.useMemo(() => {
    const checked = visibleProducts.filter((p) => selectedIds[p.id]);
    return checked.length > 0 ? checked : visibleProducts;
  }, [selectedIds, visibleProducts]);

  const bulkEntries = React.useMemo(() => {
    const customCount = Math.max(1, Math.floor(Number(bulkCustomCopies) || 1));
    return bulkSelectedProducts.map((p) => ({
      product: p,
      copies:
        bulkCopyMode === "one"
          ? 1
          : bulkCopyMode === "stock"
            ? Math.max(1, p.stock)
            : customCount,
    }));
  }, [bulkCopyMode, bulkCustomCopies, bulkSelectedProducts]);

  const totalBulkTags = bulkEntries.reduce((sum, e) => sum + e.copies, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Package className="size-5 text-amber-600" />
            POS Products &amp; Stock (Standalone)
          </h1>
          <p className="text-xs text-slate-500">
            Manage retail billing items, barcodes, prices, GST/HSN, and counter stock independently of the website.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadProducts(query);
            }}
            className="flex gap-2"
          >
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, SKU, or barcode..."
              className="w-60 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              <Search className="size-3.5" /> Search
            </button>
          </form>

          <button
            type="button"
            onClick={() => setLowStockOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
              lowStockOnly
                ? "border-red-300 bg-red-50 text-red-700"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            Low Stock (≤ 5)
          </button>

          <button
            type="button"
            onClick={() => setShowBulkPrint((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
              showBulkPrint
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Printer className="size-3.5" />
            Bulk Print Barcodes
          </button>

          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
          >
            {showAdd ? <X className="size-3.5" /> : <Plus className="size-3.5" />}
            {showAdd ? "Cancel" : "Add POS Item"}
          </button>
        </div>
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

      {showBulkPrint && (
        <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-xs space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-slate-900">Bulk Print Barcode Stickers (by Added Date Range or Selection)</h2>
              <p className="text-[11px] text-slate-500">
                Filter newly added products by date range (or check specific items below) and print scannable Code 128 tags.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setBulkFromDate("");
                setBulkToDate("");
                setSelectedIds({});
              }}
              className="text-[11px] font-semibold text-slate-600 hover:underline"
            >
              Show All Dates
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="text-[10px] font-bold text-slate-500 block mb-0.5">Added From</span>
              <input
                type="date"
                value={bulkFromDate}
                onChange={(e) => setBulkFromDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-bold text-slate-500 block mb-0.5">Added To</span>
              <input
                type="date"
                value={bulkToDate}
                onChange={(e) => setBulkToDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-bold text-slate-500 block mb-0.5">Copies / Product</span>
              <select
                value={bulkCopyMode}
                onChange={(e) => setBulkCopyMode(e.target.value as "one" | "stock" | "custom")}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
              >
                <option value="stock">Match Stock Qty</option>
                <option value="one">1 Tag per Product</option>
                <option value="custom">Custom Qty</option>
              </select>
            </label>
            {bulkCopyMode === "custom" && (
              <label className="block">
                <span className="text-[10px] font-bold text-slate-500 block mb-0.5">Qty Each</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={bulkCustomCopies}
                  onChange={(e) => setBulkCustomCopies(e.target.value)}
                  className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </label>
            )}
            <button
              type="button"
              disabled={totalBulkTags === 0}
              onClick={() => printBarcodeTags(bulkEntries)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
            >
              <Printer className="size-3.5" />
              Print {totalBulkTags} Tag{totalBulkTags === 1 ? "" : "s"} ({bulkSelectedProducts.length} items)
            </button>
          </div>
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-amber-300 bg-white p-4 shadow-xs space-y-3 text-xs"
        >
          <h2 className="font-bold text-slate-900">New Standalone POS Item</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="col-span-2 block">
              <span className="text-[10px] font-semibold text-slate-500">Product Name *</span>
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Cotton Polo T-Shirt"
                className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">SKU (auto if blank)</span>
              <input
                value={newSku}
                onChange={(e) => setNewSku(e.target.value.toUpperCase())}
                placeholder="POLO-BLK-M"
                className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono uppercase"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Barcode</span>
              <input
                value={newBarcode}
                onChange={(e) => setNewBarcode(e.target.value)}
                placeholder="Scan or type barcode"
                className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Category</span>
              <input
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Size</span>
              <input
                value={newSize}
                onChange={(e) => setNewSize(e.target.value)}
                placeholder="M / L / XL"
                className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Color</span>
              <input
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                placeholder="Black / Navy"
                className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Rack</span>
              <input
                value={newRack}
                onChange={(e) => setNewRack(e.target.value)}
                placeholder="F1-R2"
                className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">MRP (₹) *</span>
              <input
                required
                type="number"
                min={1}
                step="0.01"
                value={newMrp}
                onChange={(e) => setNewMrp(e.target.value)}
                className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Selling Price (₹) *</span>
              <input
                required
                type="number"
                min={1}
                step="0.01"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Opening Stock</span>
              <input
                type="number"
                min={0}
                value={newStock}
                onChange={(e) => setNewStock(e.target.value)}
                className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[10px] font-semibold text-slate-500">GST %</span>
                <input
                  type="number"
                  min={0}
                  max={28}
                  value={newGst}
                  onChange={(e) => setNewGst(e.target.value)}
                  className="mt-0.5 w-full rounded-lg border border-slate-300 px-2 py-1.5"
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold text-slate-500">HSN</span>
                <input
                  value={newHsn}
                  onChange={(e) => setNewHsn(e.target.value)}
                  className="mt-0.5 w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono"
                />
              </label>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-slate-900 px-5 py-2 font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {creating ? "Saving..." : "Save POS Item"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-400">
          Loading POS products...
        </div>
      ) : visibleProducts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-400">
          No POS items match the current filter.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleProducts.map((p) => {
            const d = edits[p.id];
            if (!d) return null;
            return (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {showBulkPrint && (
                      <input
                        type="checkbox"
                        checked={Boolean(selectedIds[p.id])}
                        onChange={(e) =>
                          setSelectedIds((prev) => ({ ...prev, [p.id]: e.target.checked }))
                        }
                        className="size-4 rounded border-slate-300 accent-slate-900"
                      />
                    )}
                    <span className="font-mono text-[11px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                      {p.sku}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {p.categoryName}
                      {p.size ? ` • ${p.size}` : ""}
                      {p.colorName ? ` / ${p.colorName}` : ""}
                    </span>
                    {p.createdAt && (
                      <span className="text-[10px] text-slate-400">
                        Added {new Date(p.createdAt).toLocaleDateString("en-IN")}
                      </span>
                    )}
                    {p.stock <= 5 && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                        Low Stock: {p.stock}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => printBarcodeTags([{ product: p, copies: 1 }])}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Printer className="size-3" /> Print Tag
                    </button>
                    <button
                      type="button"
                      disabled={savingId === p.id}
                      onClick={() => saveItem(p.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Save className="size-3" />
                      {savingId === p.id ? "Saving..." : "Save"}
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === p.id}
                      onClick={() => void deleteItem(p)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <Trash2 className="size-3" />
                      {deletingId === p.id ? "..." : "Delete"}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-8 gap-2">
                  <label className="col-span-2 block">
                    <span className="text-[10px] text-slate-500">Name</span>
                    <input
                      value={d.name}
                      onChange={(e) =>
                        setEdits((prev) => ({ ...prev, [p.id]: { ...d, name: e.target.value } }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 font-semibold"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-slate-500">MRP (₹)</span>
                    <input
                      type="number"
                      value={d.mrpRupees}
                      onChange={(e) =>
                        setEdits((prev) => ({ ...prev, [p.id]: { ...d, mrpRupees: e.target.value } }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2 py-1"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-slate-500">Selling (₹)</span>
                    <input
                      type="number"
                      value={d.priceRupees}
                      onChange={(e) =>
                        setEdits((prev) => ({ ...prev, [p.id]: { ...d, priceRupees: e.target.value } }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 font-bold"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-slate-500">Stock</span>
                    <input
                      type="number"
                      value={d.stock}
                      onChange={(e) =>
                        setEdits((prev) => ({ ...prev, [p.id]: { ...d, stock: e.target.value } }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2 py-1"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-slate-500">GST %</span>
                    <input
                      type="number"
                      value={d.gstRate}
                      onChange={(e) =>
                        setEdits((prev) => ({ ...prev, [p.id]: { ...d, gstRate: e.target.value } }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2 py-1"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-slate-500">Barcode</span>
                    <input
                      value={d.barcode}
                      onChange={(e) =>
                        setEdits((prev) => ({ ...prev, [p.id]: { ...d, barcode: e.target.value } }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-slate-500">Rack</span>
                    <input
                      value={d.rackLocation}
                      onChange={(e) =>
                        setEdits((prev) => ({ ...prev, [p.id]: { ...d, rackLocation: e.target.value } }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2 py-1"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
