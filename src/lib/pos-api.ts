import type {
  PosCustomer,
  PosEmployee,
  PosLookupItem,
  PosOrder,
  PosPaymentInput,
  PosSection,
  PosStoreInfo,
  PosTerminal,
} from "./types";

const BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:3000"
).replace(/\/+$/, "");

export class PosApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function posFetch<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PATCH";
    token?: string | null;
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...options.headers,
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) {
    const code = json?.error?.code || "POS_API_ERROR";
    const msg = json?.error?.message || `Request failed (${res.status})`;
    throw new PosApiError(res.status, code, msg);
  }
  return json.data as T;
}

export type PosLoginResponse = {
  token: string;
  expiresAt: string;
  employee: PosEmployee;
  terminal: PosTerminal | null;
  section: PosSection | null;
  sections: PosSection[];
  terminals: PosTerminal[];
  store: PosStoreInfo;
};

export function posLogin(input: {
  email: string;
  password: string;
  terminalCode?: string;
  sectionCode?: string;
}) {
  return posFetch<PosLoginResponse>("/api/pos/auth/login", {
    method: "POST",
    body: input,
  });
}

export function posMe(token: string) {
  return posFetch<{
    employee: PosEmployee;
    terminalId: string | null;
    terminalCode: string | null;
    sectionId: string | null;
    sections: PosSection[];
    terminals: PosTerminal[];
    store: PosStoreInfo;
  }>("/api/pos/auth/me", { token });
}

export function posLookupProducts(token: string, q: string, sectionId?: string) {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (sectionId) params.set("sectionId", sectionId);
  params.set("limit", "25");
  return posFetch<{ exactMatch: boolean; items: PosLookupItem[] }>(
    `/api/pos/products/lookup?${params.toString()}`,
    { token },
  );
}

export function posLookupCustomer(token: string, phone: string) {
  return posFetch<{ found: boolean; phone: string; customer: PosCustomer | null }>(
    `/api/pos/customers/lookup?phone=${encodeURIComponent(phone)}`,
    { token },
  );
}

export function posUpsertCustomer(
  token: string,
  input: { phone: string; name?: string; email?: string },
) {
  return posFetch<{ customer: PosCustomer }>("/api/pos/customers/lookup", {
    method: "POST",
    token,
    body: input,
  });
}

export function posEvaluatePricing(
  token: string,
  input: {
    items: Array<{ variantId: string; quantity: number }>;
    couponCode?: string;
    customerPhone?: string;
    extraDiscountPaise?: number;
  },
) {
  return posFetch<{
    grossSubtotalPaise: number;
    subtotalPaise: number;
    productSavingsPaise: number;
    comboSavingsPaise: number;
    couponDiscountPaise: number;
    extraDiscountPaise: number;
    taxableSubtotalPaise: number;
    taxPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    totalPaise: number;
    couponError: string | null;
  }>("/api/pos/pricing/evaluate", {
    method: "POST",
    token,
    body: input,
  });
}

export function posCreateOrder(
  token: string,
  input: {
    items: Array<{ variantId: string; quantity: number }>;
    customerPhone?: string;
    customerName?: string;
    sectionId?: string;
    terminalId?: string;
    couponCode?: string;
    extraDiscountPaise?: number;
    managerPin?: string;
    payments: PosPaymentInput[];
    note?: string;
    idempotencyKey: string;
  },
) {
  return posFetch<{ order: PosOrder; store: PosStoreInfo; replayed: boolean }>(
    "/api/pos/orders",
    {
      method: "POST",
      token,
      body: input,
      headers: { "X-Idempotency-Key": input.idempotencyKey },
    },
  );
}

export function posListOrders(token: string, q?: string) {
  const params = new URLSearchParams();
  if (q?.trim()) params.set("q", q.trim());
  params.set("limit", "25");
  return posFetch<{ orders: PosOrder[]; store: PosStoreInfo }>(
    `/api/pos/orders?${params.toString()}`,
    { token },
  );
}

export function posReturnOrder(
  token: string,
  orderId: string,
  input: {
    items: Array<{ orderItemId: string; quantity: number }>;
    reason: string;
    note?: string;
  },
) {
  return posFetch<{
    returnRequestId: string;
    orderStatus: string;
    refundValuePaise: number;
  }>(`/api/pos/orders/${encodeURIComponent(orderId)}/return`, {
    method: "POST",
    token,
    body: input,
  });
}
