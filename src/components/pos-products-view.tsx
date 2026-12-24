"use client";

import * as React from "react";
import { Package, Plus, Printer, Save, Search, X } from "lucide-react";
import { posCreateProduct, posListManagedProducts, posUpdateProduct } from "@/lib/pos-api";
import { formatInr, type PosManagedProduct } from "@/lib/types";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function printBarcodeTag(p: PosManagedProduct) {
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
  const code = p.barcode || p.sku;
  const variant = [p.size, p.colorName].filter(Boolean).join(" / ");
  doc.open();
  doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8" /><title>Tag</title>
<style>
  @page { size: 50mm 28mm; margin: 0; }
  html, body { margin: 0; padding: 0; width: 50mm; height: 28mm; font-family: Arial, sans-serif; }
  .tag { padding: 2mm 2.5mm; border: 1px dashed #999; width: 45mm; height: 23mm; display: flex; flex-direction: column; justify-content: space-between; }
  .title { font-size: 9px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .meta { font-size: 8px; color: #333; }
  .code { font-family: monospace; font-size: 11px; font-weight: 700; letter-spacing: 1px; border-top: 2px solid #000; border-bottom: 2px solid #000; padding: 1.5px 0; text-align: center; }
  .price { display: flex; justify-content: space-between; font-size: 9px; font-weight: 700; }
  .mrp { text-decoration: line-through; color: #666; font-weight: 400; }
</style></head><body>
  <div class="tag">
    <div>
      <div class="title">${escapeHtml(p.name)}</div>
      <div class="meta">${escapeHtml(variant || p.categoryName)} • ${escapeHtml(p.sku)}</div>
    </div>
    <div class="code">*${escapeHtml(code)}*</div>
    <div class="price">
      <span class="mrp">MRP ${escapeHtml(formatInr(p.mrpPaise))}</span>
      <span>OFFER ${escapeHtml(formatInr(p.pricePaise))}</span>
    </div>
  </div>
</body></html>`);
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
  const [lowStockOnly, setLowStockOnly] = React.useState(false);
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
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-400">
          No POS items found. Click <strong>Add POS Item</strong> above to create your first billing item.
        </div>
      ) : (
        <div className="space-y-3">
          {products
            .filter((p) => (!lowStockOnly ? true : p.stock <= 5))
            .map((p) => {
            const d = edits[p.id];
            if (!d) return null;
            return (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                      {p.sku}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {p.categoryName}
                      {p.size ? ` • ${p.size}` : ""}
                      {p.colorName ? ` / ${p.colorName}` : ""}
                    </span>
                    {p.stock <= 5 && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                        Low Stock: {p.stock}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => printBarcodeTag(p)}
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
