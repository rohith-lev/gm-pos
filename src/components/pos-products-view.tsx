"use client";

import * as React from "react";
import { Package, Save, Search } from "lucide-react";
import { posListManagedProducts, posUpdateProduct, posUpdateVariant } from "@/lib/pos-api";
import type { PosManagedProduct } from "@/lib/types";

export function PosProductsView({ token }: { token: string }) {
  const [query, setQuery] = React.useState("");
  const [products, setProducts] = React.useState<PosManagedProduct[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [banner, setBanner] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [productEdits, setProductEdits] = React.useState<
    Record<string, { name: string; gstRate: string; hsnCode: string }>
  >({});

  const [variantEdits, setVariantEdits] = React.useState<
    Record<
      string,
      { priceRupees: string; mrpRupees: string; onHand: string; barcode: string; rackLocation: string }
    >
  >({});

  const loadProducts = React.useCallback(
    async (q = "") => {
      setLoading(true);
      try {
        const res = await posListManagedProducts(token, q);
        setProducts(res.products);
        const pEdits: typeof productEdits = {};
        const vEdits: typeof variantEdits = {};
        for (const p of res.products) {
          pEdits[p.id] = {
            name: p.name,
            gstRate: String(p.gstRate),
            hsnCode: p.hsnCode || "61091000",
          };
          for (const v of p.variants) {
            vEdits[v.id] = {
              priceRupees: String(v.pricePaise / 100),
              mrpRupees: String(v.mrpPaise / 100),
              onHand: String(v.onHand),
              barcode: v.barcode || "",
              rackLocation: v.rackLocation || "",
            };
          }
        }
        setProductEdits(pEdits);
        setVariantEdits(vEdits);
      } catch (err) {
        setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to load products." });
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  React.useEffect(() => {
    void loadProducts("");
  }, [loadProducts]);

  async function saveVariant(variantId: string) {
    const draft = variantEdits[variantId];
    if (!draft) return;
    const pricePaise = Math.round((Number(draft.priceRupees) || 0) * 100);
    const mrpPaise = Math.round((Number(draft.mrpRupees) || 0) * 100);
    const onHand = Math.floor(Number(draft.onHand));
    if (pricePaise <= 0) {
      setBanner({ type: "err", text: "Selling price must be greater than ₹0." });
      return;
    }
    if (mrpPaise < pricePaise) {
      setBanner({ type: "err", text: "MRP cannot be less than Selling Price." });
      return;
    }
    if (!Number.isFinite(onHand) || onHand < 0) {
      setBanner({ type: "err", text: "Stock quantity must be 0 or more." });
      return;
    }
    setSavingId(variantId);
    setBanner(null);
    try {
      await posUpdateVariant(token, variantId, {
        pricePaise,
        mrpPaise,
        onHand,
        barcode: draft.barcode.trim() || null,
        rackLocation: draft.rackLocation.trim() || null,
      });
      setBanner({ type: "ok", text: "Variant updated & synced across Website and POS." });
      void loadProducts(query);
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to update variant." });
    } finally {
      setSavingId(null);
    }
  }

  async function saveProductHeader(productId: string) {
    const draft = productEdits[productId];
    if (!draft) return;
    const trimmedName = draft.name.trim();
    if (trimmedName.length < 2) {
      setBanner({ type: "err", text: "Product name must be at least 2 characters." });
      return;
    }
    setSavingId(productId);
    setBanner(null);
    try {
      await posUpdateProduct(token, productId, {
        name: trimmedName,
        gstRate: Math.max(0, Math.min(28, Number(draft.gstRate) || 0)),
        hsnCode: draft.hsnCode.trim() || null,
      });
      setBanner({ type: "ok", text: `Updated product "${trimmedName}".` });
      void loadProducts(query);
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Failed to update product." });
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
            Product &amp; Stock Editor
          </h1>
          <p className="text-xs text-slate-500">
            Update prices, GST/HSN, barcodes, rack locations, and stock levels (new products with photos are added in Store Admin).
          </p>
        </div>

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

      {banner && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            banner.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {banner.text}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-400">
          Loading products...
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-400">
          No products matched your search.
        </div>
      ) : (
        <div className="space-y-4">
          {products.map((p) => {
            const pEdit = productEdits[p.id];
            return (
              <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 text-xs">
                {pEdit && (
                  <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="flex flex-wrap items-end gap-2 flex-1">
                      <label className="block flex-1 min-w-48">
                        <span className="text-[10px] font-semibold text-slate-500">Product Name</span>
                        <input
                          value={pEdit.name}
                          onChange={(e) =>
                            setProductEdits((prev) => ({
                              ...prev,
                              [p.id]: { ...pEdit, name: e.target.value },
                            }))
                          }
                          className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold text-slate-900"
                        />
                      </label>
                      <label className="block w-20">
                        <span className="text-[10px] font-semibold text-slate-500">GST %</span>
                        <input
                          type="number"
                          min={0}
                          max={28}
                          value={pEdit.gstRate}
                          onChange={(e) =>
                            setProductEdits((prev) => ({
                              ...prev,
                              [p.id]: { ...pEdit, gstRate: e.target.value },
                            }))
                          }
                          className="mt-0.5 w-full rounded-lg border border-slate-300 px-2 py-1.5"
                        />
                      </label>
                      <label className="block w-28">
                        <span className="text-[10px] font-semibold text-slate-500">HSN Code</span>
                        <input
                          value={pEdit.hsnCode}
                          onChange={(e) =>
                            setProductEdits((prev) => ({
                              ...prev,
                              [p.id]: { ...pEdit, hsnCode: e.target.value },
                            }))
                          }
                          className="mt-0.5 w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={savingId === p.id}
                        onClick={() => saveProductHeader(p.id)}
                        className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold hover:bg-slate-100"
                      >
                        {savingId === p.id ? "Saving..." : "Save Product Info"}
                      </button>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {p.categoryName} {p.brandName ? `• ${p.brandName}` : ""}
                    </span>
                  </div>
                )}

                <div className="space-y-2">
                  {p.variants.map((v) => {
                    const d = variantEdits[v.id];
                    if (!d) return null;
                    return (
                      <div
                        key={v.id}
                        className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-center rounded-xl bg-slate-50 border border-slate-200 p-2.5"
                      >
                        <div className="col-span-2 sm:col-span-1">
                          <p className="font-bold text-slate-900">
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
                              setVariantEdits((prev) => ({
                                ...prev,
                                [v.id]: { ...d, mrpRupees: e.target.value },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[10px] text-slate-500">Selling (₹)</span>
                          <input
                            type="number"
                            value={d.priceRupees}
                            onChange={(e) =>
                              setVariantEdits((prev) => ({
                                ...prev,
                                [v.id]: { ...d, priceRupees: e.target.value },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-bold"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[10px] text-slate-500">Stock</span>
                          <input
                            type="number"
                            value={d.onHand}
                            onChange={(e) =>
                              setVariantEdits((prev) => ({
                                ...prev,
                                [v.id]: { ...d, onHand: e.target.value },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[10px] text-slate-500">Barcode</span>
                          <input
                            value={d.barcode}
                            onChange={(e) =>
                              setVariantEdits((prev) => ({
                                ...prev,
                                [v.id]: { ...d, barcode: e.target.value },
                              }))
                            }
                            placeholder="Optional"
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[10px] text-slate-500">Rack</span>
                          <input
                            value={d.rackLocation}
                            onChange={(e) =>
                              setVariantEdits((prev) => ({
                                ...prev,
                                [v.id]: { ...d, rackLocation: e.target.value },
                              }))
                            }
                            placeholder="F1-R2"
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1"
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
            );
          })}
        </div>
      )}
    </div>
  );
}
