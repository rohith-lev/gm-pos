"use client";

import * as React from "react";
import { Package, Plus, Save, Search, X } from "lucide-react";
import {
  posCreateProduct,
  posGetCatalogMeta,
  posListManagedProducts,
  posUpdateProduct,
  posUpdateVariant,
} from "@/lib/pos-api";
import { formatInr, type PosCatalogMeta, type PosManagedProduct } from "@/lib/types";

export function PosProductsModal({
  open,
  onClose,
  token,
}: {
  open: boolean;
  onClose: () => void;
  token: string;
}) {
  const [tab, setTab] = React.useState<"edit" | "create">("edit");
  const [query, setQuery] = React.useState("");
  const [products, setProducts] = React.useState<PosManagedProduct[]>([]);
  const [meta, setMeta] = React.useState<PosCatalogMeta | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [banner, setBanner] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Variant inline edits keyed by variantId
  const [edits, setEdits] = React.useState<
    Record<
      string,
      { priceRupees: string; mrpRupees: string; onHand: string; barcode: string; rackLocation: string }
    >
  >({});

  // New Product form
  const [newName, setNewName] = React.useState("");
  const [newCategoryId, setNewCategoryId] = React.useState("");
  const [newBrandId, setNewBrandId] = React.useState("");
  const [newGstRate, setNewGstRate] = React.useState("5");
  const [newHsn, setNewHsn] = React.useState("61091000");
  const [newStatus, setNewStatus] = React.useState<"PUBLISHED" | "DRAFT">("PUBLISHED");
  const [newSize, setNewSize] = React.useState("M");
  const [newColor, setNewColor] = React.useState("Pure White");
  const [newMrp, setNewMrp] = React.useState("999");
  const [newPrice, setNewPrice] = React.useState("699");
  const [newStock, setNewStock] = React.useState("25");
  const [newBarcode, setNewBarcode] = React.useState("");
  const [newSectionId, setNewSectionId] = React.useState("");
  const [newRack, setNewRack] = React.useState("");
  const [creating, setCreating] = React.useState(false);

  const loadProducts = React.useCallback(
    async (q = "") => {
      setLoading(true);
      try {
        const res = await posListManagedProducts(token, q);
        setProducts(res.products);
        const nextEdits: typeof edits = {};
        for (const p of res.products) {
          for (const v of p.variants) {
            nextEdits[v.id] = {
              priceRupees: String(v.pricePaise / 100),
              mrpRupees: String(v.mrpPaise / 100),
              onHand: String(v.onHand),
              barcode: v.barcode || "",
              rackLocation: v.rackLocation || "",
            };
          }
        }
        setEdits(nextEdits);
      } catch (err) {
        setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to load products." });
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  React.useEffect(() => {
    if (!open) return;
    setBanner(null);
    void loadProducts(query);
    if (!meta) {
      posGetCatalogMeta(token)
        .then((m) => {
          setMeta(m);
          if (!newCategoryId && m.categories[0]) {
            setNewCategoryId(m.categories[0].id);
          }
        })
        .catch(() => {});
    }
  }, [open, token, meta, newCategoryId, loadProducts, query]);

  if (!open) return null;

  async function saveVariant(variantId: string) {
    const draft = edits[variantId];
    if (!draft) return;
    setSavingId(variantId);
    setBanner(null);
    try {
      const pricePaise = Math.round((Number(draft.priceRupees) || 0) * 100);
      const mrpPaise = Math.round((Number(draft.mrpRupees) || 0) * 100);
      const onHand = Math.max(0, Math.floor(Number(draft.onHand) || 0));
      await posUpdateVariant(token, variantId, {
        pricePaise,
        mrpPaise,
        onHand,
        barcode: draft.barcode.trim() || null,
        rackLocation: draft.rackLocation.trim() || null,
      });
      setBanner({ type: "ok", text: "Variant updated & synced with website + POS." });
      void loadProducts(query);
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to update variant." });
    } finally {
      setSavingId(null);
    }
  }

  async function handleUpdateProductNameGst(p: PosManagedProduct, name: string, gstRate: number) {
    setSavingId(p.id);
    setBanner(null);
    try {
      await posUpdateProduct(token, p.id, { name, gstRate });
      setBanner({ type: "ok", text: `Updated ${name}.` });
      void loadProducts(query);
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to update product." });
    } finally {
      setSavingId(null);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newCategoryId) {
      setBanner({ type: "err", text: "Product name and category are required." });
      return;
    }
    setCreating(true);
    setBanner(null);
    try {
      const pricePaise = Math.round((Number(newPrice) || 0) * 100);
      const mrpPaise = Math.round((Number(newMrp) || 0) * 100);
      const created = await posCreateProduct(token, {
        name: newName.trim(),
        categoryId: newCategoryId,
        brandId: newBrandId || null,
        hsnCode: newHsn.trim() || "61091000",
        gstRate: Number(newGstRate) || 0,
        status: newStatus,
        variants: [
          {
            size: newSize.trim() || "M",
            colorName: newColor.trim() || "Pure White",
            pricePaise,
            mrpPaise,
            onHand: Math.max(0, Math.floor(Number(newStock) || 0)),
            barcode: newBarcode.trim() || null,
            sectionId: newSectionId || null,
            rackLocation: newRack.trim() || null,
            isActive: true,
          },
        ],
      });
      setBanner({ type: "ok", text: `Product "${created.name}" created! Ready to scan.` });
      setNewName("");
      setNewBarcode("");
      setTab("edit");
      void loadProducts(created.name);
      setQuery(created.name);
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to create product." });
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
      <div className="w-full max-w-4xl max-h-[88vh] rounded-2xl bg-white shadow-xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Package className="size-4 text-amber-600" />
              POS Product &amp; Stock Manager
            </h2>
            <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab("edit")}
                className={`px-3 py-1 rounded-md font-semibold ${
                  tab === "edit" ? "bg-slate-900 text-white" : "text-slate-600"
                }`}
              >
                Edit Products
              </button>
              <button
                type="button"
                onClick={() => setTab("create")}
                className={`px-3 py-1 rounded-md font-semibold flex items-center gap-1 ${
                  tab === "create" ? "bg-slate-900 text-white" : "text-slate-600"
                }`}
              >
                <Plus className="size-3" /> Add Product
              </button>
            </div>
          </div>
          <button type="button" onClick={onClose}>
            <X className="size-4" />
          </button>
        </div>

        {banner && (
          <div
            className={`px-5 py-2 text-xs font-semibold border-b ${
              banner.type === "ok"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-red-50 text-red-700 border-red-200"
            }`}
          >
            {banner.text}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {tab === "edit" ? (
            <div className="space-y-4">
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
                  placeholder="Search product name, SKU, or barcode..."
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-4 py-2 font-bold text-white"
                >
                  <Search className="size-3.5" /> Search
                </button>
              </form>

              {loading ? (
                <p className="text-center py-8 text-slate-400">Loading products...</p>
              ) : products.length === 0 ? (
                <p className="text-center py-8 text-slate-400">No products matched.</p>
              ) : (
                <div className="space-y-3">
                  {products.map((p) => (
                    <div key={p.id} className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/40">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900">
                            {p.name}{" "}
                            <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-normal">
                              {p.status}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {p.categoryName} {p.brandName ? `• ${p.brandName}` : ""} • GST {p.gstRate}%
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={savingId === p.id}
                          onClick={() => {
                            const nextName = window.prompt("Product Name:", p.name);
                            if (!nextName || nextName.trim().length < 3) return;
                            const nextGst = window.prompt("GST Rate (%):", String(p.gstRate));
                            const gstNum = Number(nextGst);
                            if (!Number.isFinite(gstNum) || gstNum < 0 || gstNum > 28) return;
                            void handleUpdateProductNameGst(p, nextName.trim(), gstNum);
                          }}
                          className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-100"
                        >
                          Edit Name / GST
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        {p.variants.map((v) => {
                          const d = edits[v.id];
                          if (!d) return null;
                          return (
                            <div
                              key={v.id}
                              className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-center rounded-lg bg-white border border-slate-200 p-2"
                            >
                              <div className="col-span-2 sm:col-span-1">
                                <p className="font-semibold text-slate-800">
                                  {v.size || "Std"} / {v.colorName || "-"}
                                </p>
                                <p className="font-mono text-[10px] text-slate-500 truncate">{v.sku}</p>
                              </div>
                              <label className="block">
                                <span className="text-[10px] text-slate-500">MRP (₹)</span>
                                <input
                                  type="number"
                                  value={d.mrpRupees}
                                  onChange={(e) =>
                                    setEdits((prev) => ({
                                      ...prev,
                                      [v.id]: { ...d, mrpRupees: e.target.value },
                                    }))
                                  }
                                  className="w-full rounded border border-slate-300 px-2 py-1"
                                />
                              </label>
                              <label className="block">
                                <span className="text-[10px] text-slate-500">Selling (₹)</span>
                                <input
                                  type="number"
                                  value={d.priceRupees}
                                  onChange={(e) =>
                                    setEdits((prev) => ({
                                      ...prev,
                                      [v.id]: { ...d, priceRupees: e.target.value },
                                    }))
                                  }
                                  className="w-full rounded border border-slate-300 px-2 py-1 font-bold"
                                />
                              </label>
                              <label className="block">
                                <span className="text-[10px] text-slate-500">Stock</span>
                                <input
                                  type="number"
                                  value={d.onHand}
                                  onChange={(e) =>
                                    setEdits((prev) => ({
                                      ...prev,
                                      [v.id]: { ...d, onHand: e.target.value },
                                    }))
                                  }
                                  className="w-full rounded border border-slate-300 px-2 py-1"
                                />
                              </label>
                              <label className="block">
                                <span className="text-[10px] text-slate-500">Barcode</span>
                                <input
                                  value={d.barcode}
                                  onChange={(e) =>
                                    setEdits((prev) => ({
                                      ...prev,
                                      [v.id]: { ...d, barcode: e.target.value },
                                    }))
                                  }
                                  placeholder="Optional"
                                  className="w-full rounded border border-slate-300 px-2 py-1 font-mono"
                                />
                              </label>
                              <label className="block">
                                <span className="text-[10px] text-slate-500">Rack</span>
                                <input
                                  value={d.rackLocation}
                                  onChange={(e) =>
                                    setEdits((prev) => ({
                                      ...prev,
                                      [v.id]: { ...d, rackLocation: e.target.value },
                                    }))
                                  }
                                  placeholder="F1-R2"
                                  className="w-full rounded border border-slate-300 px-2 py-1"
                                />
                              </label>
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  disabled={savingId === v.id}
                                  onClick={() => saveVariant(v.id)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                                >
                                  <Save className="size-3" />
                                  {savingId === v.id ? "..." : "Save"}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block sm:col-span-2">
                <span className="font-semibold text-slate-700">Product Name *</span>
                <input
                  required
                  minLength={3}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Classic Cotton Polo"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">Status</span>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as "PUBLISHED" | "DRAFT")}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="PUBLISHED">Published (Billable Immediately)</option>
                  <option value="DRAFT">Draft</option>
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">Category *</span>
                <select
                  required
                  value={newCategoryId}
                  onChange={(e) => setNewCategoryId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {meta?.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">Brand</span>
                <select
                  value={newBrandId}
                  onChange={(e) => setNewBrandId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="">No Brand</option>
                  {meta?.brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">GST Rate (%) / HSN</span>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={28}
                    value={newGstRate}
                    onChange={(e) => setNewGstRate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                  <input
                    value={newHsn}
                    onChange={(e) => setNewHsn(e.target.value)}
                    placeholder="HSN"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
                  />
                </div>
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">Size</span>
                <input
                  value={newSize}
                  onChange={(e) => setNewSize(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">Color</span>
                <input
                  value={newColor}
                  onChange={(e) => setNewColor(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">Barcode (optional)</span>
                <input
                  value={newBarcode}
                  onChange={(e) => setNewBarcode(e.target.value)}
                  placeholder="Unique barcode"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">MRP (₹) *</span>
                <input
                  type="number"
                  required
                  min={1}
                  value={newMrp}
                  onChange={(e) => setNewMrp(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">Selling Price (₹) *</span>
                <input
                  type="number"
                  required
                  min={1}
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-bold"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">Opening Stock *</span>
                <input
                  type="number"
                  required
                  min={0}
                  value={newStock}
                  onChange={(e) => setNewStock(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">Section</span>
                <select
                  value={newSectionId}
                  onChange={(e) => setNewSectionId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="">Any Section</option>
                  {meta?.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">Rack Location</span>
                <input
                  value={newRack}
                  onChange={(e) => setNewRack(e.target.value)}
                  placeholder="e.g. F1-R3"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>

              <div className="sm:col-span-3 flex items-center justify-between pt-2 border-t border-slate-200">
                <p className="text-[11px] text-slate-500">
                  SKU is auto-generated uniquely. Preview: {formatInr(Math.round((Number(newPrice) || 0) * 100))}
                </p>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-amber-400 px-5 py-2.5 font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  {creating ? "Creating..." : "Create Product"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
