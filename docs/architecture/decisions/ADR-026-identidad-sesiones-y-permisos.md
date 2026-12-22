# ADR-026: Identidad, sesiones y permisos de la V1 (`1.0.0`)

- **Estado:** Aceptado por el PO el 22-dic-2026 (`TV2-003`, S08, decisión `D-101` en `docs/agent-work/S08-decisiones-po.md`).
- **Relacionado con:** ADR-007 (PII), ADR-010 (backend), ADR-025 (fases). Decisiones del PO `D-82` a `D-101`.
- **Detalle:** [identidad y sesiones](../backend/07-identidad-y-sesiones.md) y [matriz de permisos](../backend/08-matriz-de-permisos.md).

## Contexto

La `1.0.0` necesita cuentas. `D-86` pide un proveedor OIDC **gestionado**, gratuito, sin tarjeta y con región cercana al VPS, que está en España. Tres hechos pesan en la elección:

1. Un `owner` ve documentos de identidad de otras personas (`D-84`). Que alguien entre en su cuenta es el peor caso.
2. La app es una PWA y ya guarda datos en el navegador. Un token al alcance de JavaScript sería un riesgo más.
3. Los subdominios de `serbaros.com` son «el mismo sitio» para el navegador: `SameSite` no protege a uno de otro.

## Decisión

1. **Proveedor: Logto Cloud, plan gratuito, región Europa (Países Bajos).** Siempre detrás del puerto `IdentityVerifier`.
2. **Varias formas de entrar y una sola cuenta por persona, activadas por etapas (`D-96`).** Primero, código por correo y Google; después, contraseña; Apple, con la app de iOS. Las cuentas se unen por correo **verificado** ([07, §2](../backend/07-identidad-y-sesiones.md#formas-de-entrar)). El plan gratuito de Logto no incluye MFA, passkeys, bloqueo por intentos ni CAPTCHA: por eso la contraseña, la vía más expuesta a claves reutilizadas, no se activa hasta pasar la condición de abajo.
3. **La API hace de cliente OIDC confidencial** (patrón BFF): Authorization Code con PKCE, `state` y `nonce`. Los tokens del proveedor no llegan al navegador.
4. **Sesión propia y opaca.** La API valida el ID token al entrar y crea su sesión: un valor aleatorio en una cookie `__Host-`, `HttpOnly`, y solo su hash en PostgreSQL. No pide ni guarda refresh tokens. «Renovar» es alargar la sesión propia, y revocar es inmediato.
5. **API en el mismo origen que la app, en `/api`.** Evita CORS en la API y permite la cookie `__Host-`.
6. **CSRF:** `SameSite=Strict`, comprobación de `Origin` y `Sec-Fetch-Site`, y una cabecera propia obligatoria.
7. **Autorización por capacidades.** Cada caso de uso declara una; la matriz dice qué rol la tiene. El rol se lee de la base de datos en cada petición y nunca viaja en un token ni en la cookie.

### Condición antes de abrir a usuarios reales

Logto admite por defecto 10 intentos por código y 10 envíos cada 10 minutos por persona. Sin otra barrera, serían unas 14.400 pruebas al día contra una cuenta: cerca de un **1,4 % diario** de acertar, con más de mil correos de aviso a la víctima. La documentación describe además un bloqueo de 60 minutos tras 100 fallos en una hora, que lo reduce a un 0,24 % como mucho, pero la página de precios marca el bloqueo como función de pago.

S10 comprueba en un tenant gratuito que el bloqueo actúa y que se pueden bajar los intentos por código a 3. Para activar la **contraseña** hace falta además que rechace claves filtradas. **Si el bloqueo no actúa, no se abre con Logto gratuito:** se pasa a Kinde, cuya protección contra ataques está siempre activa y cuenta los códigos, o a un plan de pago. El puerto `IdentityVerifier` permite cambiar sin tocar el resto.

## Comparativa

Datos de las páginas oficiales, consultadas el 22-dic-2026. **«No encontrado» significa que no aparece en las páginas leídas, no que no exista.**

| Criterio                        | Logto Cloud                  | Kinde                | ZITADEL Cloud     | Auth0                          |
| ------------------------------- | ---------------------------- | -------------------- | ----------------- | ------------------------------ |
| Límite gratuito                 | 50.000 al mes                | 10.500 al mes        | **100 al día**    | 25.000 al mes                  |
| Sin tarjeta                     | Sí                           | Sí                   | No encontrado     | Sí; el dominio propio la exige |
| Región UE                       | Países Bajos                 | Irlanda              | UE                | UE                             |
| Entornos gratuitos              | Hasta 10                     | 2                    | 1                 | 1                              |
| Contrato de datos (DPA)         | **Sí, se acepta con el uso** | **No encontrado**    | Sí                | No encontrado                  |
| Correo en producción            | Incluido                     | Incluido o propio    | Hay que poner uno | Hay que poner uno              |
| MFA gratuita                    | **No**                       | Sí                   | No encontrado     | No; passkeys sí                |
| Bloqueo por intentos gratuito   | **No, según sus precios**    | Sí; plan no indicado | No encontrado     | No comprobado                  |
| Cierre avisado por el proveedor | Sí                           | No encontrado        | No encontrado     | Solo Enterprise                |
| Borrar usuarios por API         | Sí                           | Sí                   | No encontrado     | Sí                             |
| Código abierto                  | Sí (MPL-2.0)                 | No encontrado        | Sí (AGPL-3.0)     | No comprobado                  |

**Por qué Logto y no Kinde.** Kinde protege mejor el acceso en su plan gratuito. Logto documenta el contrato de tratamiento de datos, el aviso de cierre de sesión y tres entornos separados. Como hay PII de terceros, el contrato pesa más, y empezar sin contraseña compensa buena parte de la diferencia. Con Google, la cuenta hereda la verificación en dos pasos de quien la tenga activada. **Si Kinde facilita un DPA, es la alternativa natural**, y el puerto permite cambiar.

## Alternativas

1. **ZITADEL autoalojado en el VPS.** Lo planteó el PO. A favor: incluye MFA y passkeys, no tiene límite de usuarios, no añade un tercero y los datos se quedan en España. **No se recomienda ahora:**
   - Su documentación pide unos 512 MB para el servicio. Hay que sumar un contenedor de login, sin cifra publicada, y su base de datos. El margen estimado del VPS, sin medir, es de unos 700 MB para todo, y `staging` necesitaría una segunda instancia.
   - Avisa de picos de CPU al cifrar contraseñas y recomienda 4 núcleos para eso; el VPS los comparte con todo lo demás.
   - Aplicar los parches sería tarea nuestra. La primera página de sus avisos de seguridad muestra 10 publicados en diciembre de 2026, uno crítico y cuatro altos.
   - Perder su clave maestra impide leer los datos cifrados, y el correo de acceso necesitaría un SMTP propio.
   - Contradice `D-86`. **Se puede retomar** con un VPS mayor o si la medición real demuestra que cabe con holgura. El PO aprobó Logto en `D-97`.
2. **Logto autoalojado.** Su mínimo recomendado son 8 GB de RAM. No cabe.
3. **Keycloak autoalojado.** Descartado en `D-86`.
4. **Amazon Cognito, Microsoft Entra External ID, Clerk y Supabase Auth.** No se analizaron a fondo. Supabase pausa los proyectos gratuitos tras una semana sin actividad; Cognito cobra el correo aparte; Clerk no da MFA gratis. En Cognito, Entra y Clerk **no se ha comprobado** la región de los datos, ni en Cognito y Entra si piden tarjeta.
5. **Tokens en el navegador (SPA con PKCE y refresh token).** Es lo más habitual y no necesita tabla de sesiones. La guía del IETF para aplicaciones de navegador (RFC 10017) lo sitúa como la opción menos segura y lo desaconseja con datos personales.
6. **Autenticación propia.** Descartada: el backlog excluye la criptografía de autenticación propia.

## Consecuencias

- (+) Un fallo XSS no puede llevarse la sesión, aunque sí actuar mientras la página esté abierta.
- (+) Cerrar todas las sesiones o expulsar a alguien surte efecto en la siguiente petición.
- (+) Si Logto cae, quien ya ha entrado sigue trabajando.
- (−) **Sin segundo factor.** La seguridad de la cuenta es la del correo de la persona, y esa cuenta puede ver documentos de terceros. El PO acepta este riesgo (`D-97`).
- (−) La API guarda estado de sesión: una consulta más por petición.
- (−) Una credencial de la API permite borrar usuarios en Logto. Se guarda como secreto y se limita su alcance.
- (−) Al activar contraseñas aparece un coste de salida: no se ha encontrado cómo exportar sus hashes. Quien las use tendría que crear otra al cambiar de proveedor.
- (−) Apple exige su programa de desarrolladores, 99 USD al año. Se aplaza a Mobile, donde esa cuenta hace falta igualmente.
- (−) Las cuentas se reconocen por `issuer` + `subject`. Cambiar de proveedor o de dominio obliga a volver a asociarlas.

## Aprobación del PO

El PO aceptó este ADR el 22-dic-2026 (`D-101`), junto con las decisiones `D-96` a `D-100`. **La condición de Logto sigue en pie**: sin el bloqueo por intentos comprobado en S10, no se abre a usuarios reales. Las altas en Logto y en Google Cloud las hace el PO, en S10: exigen aceptar sus condiciones.

## Fuentes externas (consultadas el 22-dic-2026)

- Logto: [precios](https://logto.io/pricing), [regiones y entornos](https://docs.logto.io/logto-cloud/tenant-settings), [DPA](https://logto.io/terms/dpa), [correo incluido](https://docs.logto.io/connectors/email-connectors/built-in-email-service), [borrar usuario](https://openapi.logto.io/operation/operation-deleteuser), [límite de envíos](https://docs.logto.io/security/send-rate-limit), [bloqueo por intentos](https://docs.logto.io/security/identifier-lockout), [unión de cuentas](https://docs.logto.io/end-user-flows/sign-up-and-sign-in/social-sign-in), [conector de Apple](https://docs.logto.io/integrations/apple), [requisitos autoalojado](https://docs.logto.io/logto-oss/get-started-with-oss).
- [Apple Developer Program](https://developer.apple.com/programs/whats-included/).
- Kinde: [precios](https://kinde.com/pricing/), [regiones](https://docs.kinde.com/get-started/learn-about-kinde/supported-data-regions/), [protección contra ataques](https://docs.kinde.com/build/set-up-options/attack-protection/).
- ZITADEL: [precios](https://zitadel.com/pricing), [producción](https://zitadel.com/docs/self-hosting/manage/production), [avisos de seguridad](https://github.com/zitadel/zitadel/security/advisories).
- [Auth0](https://auth0.com/pricing), [Cognito](https://aws.amazon.com/cognito/pricing/), [Entra External ID](https://azure.microsoft.com/en-us/pricing/details/microsoft-entra-external-id/), [Clerk](https://clerk.com/pricing), [Supabase](https://supabase.com/pricing).
- [OAuth 2.0 para aplicaciones de navegador](https://datatracker.ietf.org/doc/draft-ietf-oauth-browser-based-apps/) (RFC 10017), [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700), [OWASP: sesiones](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) y [CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
