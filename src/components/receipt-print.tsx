"use client";

import * as React from "react";
import { formatInr, type PosOrder, type PosStoreInfo } from "@/lib/types";

export function printThermalReceipt() {
  const el = document.getElementById("pos-thermal-receipt");
  if (!el) return;

  const existing = document.getElementById("pos-print-iframe");
  if (existing) existing.remove();

  const iframe = document.createElement("iframe");
  iframe.id = "pos-print-iframe";
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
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
  doc.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Receipt</title>
<style>
  @page { size: 80mm auto; margin: 0; }
  * { box-sizing: border-box; -webkit-font-smoothing: none; }
  html, body {
    margin: 0;
    padding: 0;
    width: 72mm;
    height: auto;
    background: #fff;
    color: #000;
    font-family: Arial, Helvetica, sans-serif;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.35;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .receipt-root { padding: 2mm 2mm; width: 72mm; color: #000; }
  .text-center { text-align: center; }
  .text-left { text-align: left; }
  .text-right { text-align: right; }
  .align-top { vertical-align: top; }
  .font-bold { font-weight: 800; }
  .font-semibold { font-weight: 700; }
  .uppercase { text-transform: uppercase; }
  .text-sm { font-size: 15px; }
  .text-xs { font-size: 13px; }
  .text-\\[11px\\] { font-size: 12px; }
  .text-\\[10px\\] { font-size: 11px; }
  .text-\\[9px\\] { font-size: 10px; }
  .border-b { border: 0; border-bottom: 1px solid #000; }
  .border-t { border: 0; border-top: 1px solid #000; }
  .border-dashed { border-bottom-style: dashed; border-top-style: dashed; }
  .pb-2 { padding-bottom: 6px; }
  .mb-2 { margin-bottom: 6px; }
  .pt-1 { padding-top: 5px; }
  .mt-1 { margin-top: 4px; }
  .py-1 { padding-top: 3px; padding-bottom: 3px; }
  .pr-1 { padding-right: 4px; }
  .col-num { padding-left: 8px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .col-qty { min-width: 24px; text-align: center; }
  .col-rate { min-width: 42px; }
  .col-amt { min-width: 54px; }
  .flex { display: flex; }
  .justify-between { justify-content: space-between; gap: 6px; }
  .w-full { width: 100%; border-collapse: collapse; }
  .space-y-0\\.5 > * + * { margin-top: 2px; }
  p { margin: 2px 0; }
</style>
</head>
<body><div class="receipt-root">${el.innerHTML}</div></body>
</html>`);
  doc.close();

  const win = iframe.contentWindow;
  if (!win) {
    iframe.remove();
    return;
  }

  const cleanup = () => {
    setTimeout(() => iframe.remove(), 500);
  };
  win.addEventListener("afterprint", cleanup, { once: true });
  win.focus();
  win.print();
}

export function ReceiptPrint({
  order,
  store,
}: {
  order: PosOrder | null;
  store: PosStoreInfo | null;
}) {
  if (!order) return null;

  return (
    <div id="pos-thermal-receipt" className="hidden print:block font-mono text-[11px] leading-snug text-black">
      <div className="text-center border-b border-dashed border-black pb-2 mb-2">
        <p className="text-sm font-bold uppercase">{store?.legalName || "GM GARMENTS"}</p>
        <p className="text-[10px]">
          {store?.addressLine || store?.address || "Tiruppur, Tamil Nadu"}
        </p>
        {store?.phone && <p className="text-[10px]">Ph: {store.phone}</p>}
        {store?.gstin && <p className="text-[10px]">GSTIN: {store.gstin}</p>}
        <p className="mt-1 font-bold text-[11px]">TAX INVOICE (RETAIL POS)</p>
      </div>

      <div className="space-y-0.5 text-[10px] border-b border-dashed border-black pb-2 mb-2">
        <div className="flex justify-between">
          <span>Bill #: {order.number}</span>
          <span>{new Date(order.createdAt).toLocaleDateString("en-IN")}</span>
        </div>
        <div className="flex justify-between">
          <span>Billed By: {order.billedBy?.name || "Staff"}</span>
          <span>{new Date(order.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
        </div>
        {(order.terminal || order.section) && (
          <div className="flex justify-between">
            <span>Counter: {order.terminal?.name || "-"}</span>
            <span>Sec: {order.section?.name || "-"}</span>
          </div>
        )}
        <div>
          Customer: {order.customer.name} ({order.customer.phone})
        </div>
      </div>

      <table className="w-full text-[10px] border-b border-dashed border-black mb-2">
        <thead>
          <tr className="border-b border-black">
            <th className="text-left py-1">Item / HSN</th>
            <th className="py-1 col-num col-qty">Qty</th>
            <th className="text-right py-1 col-num col-rate">Rate</th>
            <th className="text-right py-1 col-num col-amt">Amt</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item) => (
            <tr key={item.id}>
              <td className="py-1 pr-1">
                <div className="font-semibold">{item.productName}</div>
                <div className="text-[9px]">
                  {item.variantLabel} • HSN:{item.hsnCode || "61091000"} ({item.taxRate}%)
                </div>
              </td>
              <td className="align-top py-1 col-num col-qty">{item.quantity}</td>
              <td className="text-right align-top py-1 col-num col-rate">
                {(item.unitPricePaise / 100).toFixed(0)}
              </td>
              <td className="text-right align-top py-1 col-num col-amt">
                {(item.totalPaise / 100).toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {(() => {
        const grossSellingPaise = order.items.reduce(
          (acc, item) => acc + item.unitPricePaise * item.quantity,
          0,
        );
        const taxablePaise = Math.max(0, order.totalPaise - order.taxPaise);
        const offerSavingsPaise = Math.max(0, grossSellingPaise - order.subtotalPaise);
        const extraDiscountPaise = Math.max(
          0,
          order.subtotalPaise - order.couponDiscountPaise - taxablePaise,
        );
        return (
          <div className="space-y-0.5 text-[10px] border-b border-dashed border-black pb-2 mb-2">
            <div className="flex justify-between">
              <span>Items Total</span>
              <span>{formatInr(grossSellingPaise)}</span>
            </div>
            {offerSavingsPaise > 0 && (
              <div className="flex justify-between">
                <span>Offer Savings</span>
                <span>-{formatInr(offerSavingsPaise)}</span>
              </div>
            )}
            {order.couponDiscountPaise > 0 && (
              <div className="flex justify-between">
                <span>Coupon ({order.couponCode})</span>
                <span>-{formatInr(order.couponDiscountPaise)}</span>
              </div>
            )}
            {extraDiscountPaise > 0 && (
              <div className="flex justify-between">
                <span>Extra Discount</span>
                <span>-{formatInr(extraDiscountPaise)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>CGST</span>
              <span>{formatInr(order.cgstPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span>SGST</span>
              <span>{formatInr(order.sgstPaise)}</span>
            </div>
            <div className="flex justify-between text-xs font-bold border-t border-black pt-1 mt-1">
              <span>GRAND TOTAL</span>
              <span>{formatInr(order.totalPaise)}</span>
            </div>
          </div>
        );
      })()}

      <div className="space-y-0.5 text-[10px] border-b border-dashed border-black pb-2 mb-2">
        <p className="font-semibold">Payments:</p>
        {order.payments.map((p, idx) => (
          <div key={p.id || idx} className="space-y-0.5">
            <div className="flex justify-between">
              <span>{p.method || p.provider}</span>
              <span>{formatInr(p.amountPaise)}</span>
            </div>
            {(p.method === "CASH" || p.provider === "CASH") &&
              typeof p.tenderedPaise === "number" &&
              p.tenderedPaise > p.amountPaise && (
                <>
                  <div className="flex justify-between text-[9px]">
                    <span>Cash Tendered</span>
                    <span>{formatInr(p.tenderedPaise)}</span>
                  </div>
                  <div className="flex justify-between text-[9px]">
                    <span>Change Returned</span>
                    <span>{formatInr(p.changePaise ?? p.tenderedPaise - p.amountPaise)}</span>
                  </div>
                </>
              )}
          </div>
        ))}
      </div>

      <div className="text-center text-[10px]">
        <p>Thank you for shopping at {store?.legalName || "GM Garments"}!</p>
        <p>{store?.footerNote || "Goods once sold can be exchanged within 7 days with bill."}</p>
      </div>
    </div>
  );
}
