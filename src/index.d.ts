export type DavipayCurrency = "COP" | "USD";

export type DavipayClientOptions = {
  publicKey: string;
  privateKey: string;
  baseUrl?: string;
  test?: boolean;
  fetch?: typeof fetch;
};

export type CreateSessionInput = {
  amount: number;
  currency?: DavipayCurrency;
  name?: string;
  description?: string;
  responseUrl: string;
  confirmationUrl: string;
  methodsDisable?: string[];
  test?: boolean;
  timeoutMs?: number;
};

export type DavipayTransaction = Record<string, unknown>;

export type DavipayClient = {
  login(): Promise<string>;
  createSession(input: CreateSessionInput): Promise<string>;
  getTransactionDetail(reference: string): Promise<DavipayTransaction | null>;
  validateReference(reference: string): Promise<DavipayTransaction | null>;
  getTransaction(reference: string): Promise<DavipayTransaction | null>;
};

export declare const PAYMENT_METHODS: Record<string, string>;

export declare function paymentMethodLabel(code?: string | null): string;

export declare function normalizeDavipayStatus(
  value?: string | null,
): "approved" | "rejected" | "cancelled" | "pending" | "unknown";

export declare function createDavipayClient(options: DavipayClientOptions): DavipayClient;
