# Davipay Kit

Cliente mínimo y framework-agnóstico para **Davipay / ePayco**:

- Login con `publicKey` + `privateKey` (server-side).
- Creación de sesiones de pago (`sessionId`).
- Consulta de transacciones por referencia.
- Validación pública de referencias alfanuméricas (`ref_payco`).
- Mapa de métodos de pago y normalización de estados.

No incluye base de datos, panel ni interfaz: eso queda en cada proyecto.

## Instalación

```bash
bun add github:danielrozocom/davipay-kit
```

## Uso

```js
import { createDavipayClient } from "@danielrozo/davipay-kit";

const davipay = createDavipayClient({
  publicKey: process.env.DAVIPAY_PUBLIC_KEY,
  privateKey: process.env.DAVIPAY_PRIVATE_KEY,
  test: false,
});

const sessionId = await davipay.createSession({
  amount: 50000,
  currency: "COP",
  name: "Pago a Daniel Rozo",
  description: "Diseño de sitio web",
  responseUrl: "https://midominio.com/resultado-transaccion",
  confirmationUrl: "https://midominio.com/api/payments/confirmation",
  methodsDisable: [],
});
```

## Consultar una transacción

```js
const transaction = await davipay.getTransaction("6b18543b8535617ea3378d08");
// { x_response: "Aceptada", x_amount: "50000", ... }
```

## Seguridad

- Nunca expongas `privateKey` en el navegador.
- Crea la sesión y consulta transacciones desde el servidor.
- La validación pública de referencias no requiere llaves, pero úsala solo en el servidor si puedes.

## Licencia

MIT.
