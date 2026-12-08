const DEFAULT_BASE_URL = "https://apify.epayco.co";
const VALIDATION_BASE_URL = "https://secure.epayco.co/validation/v1/reference";

export const PAYMENT_METHODS = {
  AM: "American Express",
  APP: "Apple Pay",
  BA: "Baloto",
  BBC: "Botón Bancolombia",
  "BRE-VNP": "Bre-b venta no presente",
  "BRE-VP": "Bre-b venta presente",
  CB: "Credibanco Botón",
  CDV: "Cuentas Davivienda",
  COD: "Codensa",
  CR: "Crédito Credencial",
  CTP: "Click to Pay",
  DAI: "Débito Automático Interbancario",
  DC: "Diners Club",
  DM: "Débito Mastercard",
  DP: "Daviplata",
  DPA: "Daviplata App",
  DV: "Débito Visa",
  EF: "Efecty",
  EPM: "EPM",
  FMF: "Tarjeta Mefía",
  GA: "Gana",
  GPAY: "Google Pay",
  MC: "Crédito Mastercard",
  MPD: "Puntos y Crédito Davivienda",
  MPM: "Múltiples Medios de Pago (2TC)",
  PCO: "Puntos Colombia",
  POS: "Venta Presente",
  "POS-AM": "Venta Presente American Express",
  "POS-DC": "Venta Presente Diners Club",
  "POS-MC": "Venta Presente MasterCard",
  "POS-VS": "Venta Presente Visa",
  PP: "PayPal",
  PR: "Punto Red",
  PSE: "PSE",
  QR: "Código QR",
  RDP: "Recarga Daviplata PSE",
  RRF: "Recaudo Referenciado",
  RS: "Red Servi",
  SP: "SafetyPay",
  SPF: "Split Payment",
  SR: "Sured",
  T2P: "Tap To Phone",
  "TC-PSE": "Pago combinado TC + PSE",
  VS: "Crédito Visa",
};

export function paymentMethodLabel(code) {
  if (!code) return "";
  const key = String(code).toUpperCase().trim();
  return PAYMENT_METHODS[key] ?? code;
}

export function normalizeDavipayStatus(value) {
  const status = String(value ?? "").toLowerCase();
  if (/acept|aprob|success|approved|completed/.test(status)) return "approved";
  if (/cancel/.test(status)) return "cancelled";
  if (/rechaz|declin|fail|error/.test(status)) return "rejected";
  if (/pend|processing|en proceso/.test(status)) return "pending";
  return "unknown";
}

export function createDavipayClient(options = {}) {
  const {
    publicKey = "",
    privateKey = "",
    baseUrl = DEFAULT_BASE_URL,
    test = false,
    fetch: fetchImpl = globalThis.fetch,
  } = options;

  if (!publicKey || !privateKey) {
    throw new Error("Davipay: publicKey y privateKey son obligatorios.");
  }

  let cachedToken = "";
  const apiUrl = (path) => `${baseUrl.replace(/\/$/, "")}${path}`;

  async function login() {
    if (cachedToken) return cachedToken;

    const basic = Buffer.from(`${publicKey}:${privateKey}`).toString("base64");
    const response = await fetchImpl(apiUrl("/login"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${basic}`,
      },
      signal: AbortSignal.timeout(15000),
    });

    const body = await response.text();
    if (!response.ok) {
      throw new Error(`Davipay login (${response.status}): ${body.slice(0, 200)}`);
    }

    let json;
    try {
      json = JSON.parse(body);
    } catch {
      throw new Error("Davipay login devolvió una respuesta inválida.");
    }

    const token = json.token ?? json.data?.token;
    if (!token) throw new Error("Davipay no devolvió un token.");
    cachedToken = token;
    return token;
  }

  async function createSession(input) {
    const {
      amount,
      currency = "COP",
      name = "Pago",
      description = "",
      responseUrl,
      confirmationUrl,
      methodsDisable = [],
      test: testOverride,
      timeoutMs = 20000,
    } = input ?? {};

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new Error("Davipay: el monto es obligatorio.");
    }

    const token = await login();
    const response = await fetchImpl(apiUrl("/payment/session/create"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        checkout_version: "2",
        name,
        description,
        currency: currency === "USD" ? "USD" : "COP",
        amount: numericAmount,
        response: responseUrl,
        confirmation: confirmationUrl,
        test: testOverride ?? test,
        ...(Array.isArray(methodsDisable) && methodsDisable.length
          ? { methodsDisable }
          : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const body = await response.text();
    if (!response.ok) {
      throw new Error(`Davipay sesión (${response.status}): ${body.slice(0, 200)}`);
    }

    let json;
    try {
      json = JSON.parse(body);
    } catch {
      throw new Error("Davipay devolvió una respuesta inválida al crear la sesión.");
    }

    const sessionId = json.data?.sessionId;
    if (!sessionId) {
      const detail = json.textResponse || json.message || json.data?.error || body;
      throw new Error(`Davipay no devolvió sessionId: ${String(detail).slice(0, 200)}`);
    }

    return sessionId;
  }

  async function getTransactionDetail(reference) {
    if (!reference) return null;
    const token = await login();
    const attempts = [reference];
    if (/^\d+$/.test(String(reference))) attempts.push(Number(reference));

    for (const value of attempts) {
      const response = await fetchImpl(apiUrl("/transaction/detail"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ referencePayco: value }),
        signal: AbortSignal.timeout(15000),
      });

      if (!response.ok) continue;
      const text = await response.text();
      try {
        const json = JSON.parse(text);
        if (json?.data && Object.keys(json.data).length) return json.data;
      } catch {
        // Probamos el siguiente formato.
      }
    }

    return null;
  }

  async function validateReference(reference) {
    if (!reference) return null;
    const response = await fetchImpl(
      `${VALIDATION_BASE_URL}/${encodeURIComponent(reference)}`,
      { signal: AbortSignal.timeout(15000) },
    );
    if (!response.ok) return null;

    try {
      const json = await response.json();
      return json?.data && Object.keys(json.data).length ? json.data : null;
    } catch {
      return null;
    }
  }

  async function getTransaction(reference) {
    const detail = await getTransactionDetail(reference);
    if (detail) return detail;
    return validateReference(reference);
  }

  return {
    login,
    createSession,
    getTransactionDetail,
    validateReference,
    getTransaction,
  };
}
