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
  canManageProducts?: boolean;
  canViewSalesReports?: boolean;
};

export type PosSession = {
  id: string;
  employeeId: string;
  employeeName: string | null;
  terminalId: string;
  terminalName: string;
  terminalCode: string;
  sectionId: string | null;
  sectionName: string | null;
  status: "OPEN" | "CLOSED";
  openedAt: string;
  closedAt: string | null;
  openingNote: string | null;
  closingNote: string | null;
  totalBillsCount: number;
  returnedBillsCount: number;
  totalUnitsSold: number;
  firstBillNumber: string | null;
  lastBillNumber: string | null;
};

export type PosCatalogMeta = {
  categories: Array<{ id: string; name: string; slug: string; level: number; parentId: string | null }>;
  brands: Array<{ id: string; name: string; slug: string }>;
  sections: PosSection[];
};

export type PosManagedProduct = {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  categoryName: string;
  brandName: string | null;
  size: string | null;
  colorName: string | null;
  mrpPaise: number;
  pricePaise: number;
  gstRate: number;
  hsnCode: string;
  stock: number;
  rackLocation: string | null;
  sectionId: string | null;
  isActive: boolean;
};

export type PosSetupData = {
  sections: Array<{ id: string; name: string; code: string; floor: string | null; isActive: boolean }>;
  terminals: Array<{
    id: string;
    name: string;
    code: string;
    invoicePrefix: string;
    defaultSectionId: string | null;
    defaultSection: { name: string } | null;
    isActive: boolean;
  }>;
  staff: Array<{
    id: string;
    name: string | null;
    email: string | null;
    phone: string | null;
    role: "OWNER" | "MANAGER" | "STAFF";
    isActive: boolean;
    _count: { posBillsBilled: number };
  }>;
  hasOverridePin: boolean;
};

export type PosCustomerListRow = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  orderCount: number;
  totalSpentPaise: number;
  lastOrderAt: string | null;
};

export type PosSalesReport = {
  summary: {
    range: string;
    totalOrders: number;
    totalRevenuePaise: number;
    totalTaxPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    refundsOutPaise: number;
    returnedOrdersCount: number;
    netCollectionPaise: number;
    web: { orders: number; revenuePaise: number };
    pos: { orders: number; revenuePaise: number };
    payments: { RAZORPAY: number; CASH: number; UPI: number; CARD: number };
  };
  employees: Array<{ name: string; orders: number; revenuePaise: number }>;
  sections: Array<{ name: string; orders: number; revenuePaise: number }>;
  sessions: Array<{
    id: string;
    employeeName: string;
    terminalName: string;
    terminalCode: string;
    sectionName: string | null;
    status: "OPEN" | "CLOSED";
    openedAt: string;
    closedAt: string | null;
    openingNote: string | null;
    closingNote: string | null;
    totalBillsCount: number;
    returnedBillsCount: number;
    totalUnitsSold: number;
    firstBillNumber: string | null;
    lastBillNumber: string | null;
  }>;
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
