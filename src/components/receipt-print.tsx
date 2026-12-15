"use client";

import * as React from "react";
import { formatInr, type PosOrder, type PosStoreInfo } from "@/lib/types";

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
        <p className="text-[10px]">{store?.address || "Tiruppur, Tamil Nadu"}</p>
        {store?.phone && <p className="text-[10px]">Ph: {store.phone}</p>}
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
            <th className="text-right py-1">Qty</th>
            <th className="text-right py-1">Rate</th>
            <th className="text-right py-1">Amt</th>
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
              <td className="text-right align-top py-1">{item.quantity}</td>
              <td className="text-right align-top py-1">{(item.unitPricePaise / 100).toFixed(0)}</td>
              <td className="text-right align-top py-1">{(item.totalPaise / 100).toFixed(2)}</td>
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
        {order.payments.map((p) => (
          <div key={p.id} className="flex justify-between">
            <span>{p.method || p.provider}</span>
            <span>{formatInr(p.amountPaise)}</span>
          </div>
        ))}
      </div>

      <div className="text-center text-[10px]">
        <p>Thank you for shopping at GM Garments!</p>
        <p>Goods once sold can be exchanged within 7 days with bill.</p>
      </div>
    </div>
  );
}
