export type PosSection = {
  id: string;
  name: string;
  code: string;
  floor: string | null;
};

export type PosTerminal = {
  id: string;
  name: string;
  code: string;
  defaultSectionId: string | null;
  invoicePrefix: string;
};

export type PosEmployee = {
  id: string;
  name: string | null;
  email: string | null;
  role: "STAFF" | "MANAGER" | "OWNER" | string;
  canOverrideDiscount: boolean;
};

export type PosStoreInfo = {
  legalName: string;
  tradeName: string;
  address: string;
  phone: string;
};

export type PosLookupItem = {
  variantId: string;
  productId: string;
  productName: string;
  slug: string;
  brandName: string | null;
  sku: string;
  barcode: string | null;
  size: string | null;
  colorName: string | null;
  pricePaise: number;
  mrpPaise: number;
  gstRate: number;
  hsnCode: string;
  rackLocation: string | null;
  section: { id: string; name: string; code: string } | null;
  available: number;
  imageUrl: string;
};

export type PosCustomer = {
  id: string;
  name: string | null;
  phone: string | null;
  email?: string | null;
  orderCount?: number;
};

export type PosPaymentInput = {
  method: "CASH" | "UPI" | "CARD";
  amountPaise: number;
  reference?: string;
};

export type PosOrder = {
  id: string;
  number: string;
  channel: string;
  status: string;
  mrpTotalPaise: number;
  subtotalPaise: number;
  itemDiscountPaise: number;
  couponDiscountPaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  couponCode: string | null;
  phone: string;
  createdAt: string;
  paidAt: string | null;
  billedBy: { id: string; name: string | null } | null;
  section: { id: string; name: string; code: string } | null;
  terminal: { id: string; name: string; code: string } | null;
  customer: { id: string; name: string; phone: string };
  items: Array<{
    id: string;
    productName: string;
    brandName: string | null;
    variantLabel: string;
    sku: string;
    hsnCode: string | null;
    quantity: number;
    unitPricePaise: number;
    unitMrpPaise: number;
    lineDiscountPaise: number;
    taxRate: number;
    taxPaise: number;
    totalPaise: number;
  }>;
  payments: Array<{
    id: string;
    provider: string;
    amountPaise: number;
    status: string;
    method: string | null;
    providerPaymentId: string | null;
  }>;
};

export function formatInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
