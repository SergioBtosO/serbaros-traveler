# ADR-028: Idiomas de la interfaz con diccionarios propios

- **Estado:** Aceptado por el PO el 27-dic-2026 (decisiones `D-163` a `D-172` en `docs/agent-work/S12-decisiones-po.md`).
- **Relacionado con:** ADR-006 (hexagonal), ADR-016 (CSP), ADR-023 (presupuesto inicial).
- **Historia:** `TV2-028`.

## Contexto

La app nació solo en español, con unos 2.200 textos repartidos por plantillas y código. El PO pide español e inglés hasta `staging`. La app es una PWA que funciona sin conexión, se compila una vez por entorno y calcula y guarda datos cuyo formato no puede depender del idioma.

## Decisión

1. **Un solo build con los dos idiomas.** Los textos viven en archivos `*.texts.ts`, junto a la pantalla que los usa, y se declaran con `defineTexts(es, en)` (`shared/i18n`). El español fija la forma: si al inglés le falta o le sobra una clave, no compila. Van dentro del chunk de cada pantalla, así que el Service Worker ya los guarda para usarlos sin conexión.
2. **El idioma es el de `<html lang>` y no cambia hasta recargar.** `theme-boot.js` lo pone antes del primer pintado, a partir de `serbaros_traveler_language_v1`. Al elegir otro, la app guarda la elección y recarga. Así todo (rutas, constantes, `LOCALE_ID` y Zard) se lee en un solo idioma, sin mezclas.
3. **Por defecto, español.** Si el navegador está en inglés, la app lo sugiere una vez y no lo cambia sola.
4. **El despliegue decide si se ofrece**, con `languagesEnabled` en `/config/environment.json` (`LANGUAGES_ENABLED`). Un `false` devuelve al español a quien usaba inglés. No poder leerlo, por ejemplo sin conexión, no cambia nada.
5. **El núcleo no conoce el idioma.** `domain` y `application` devuelven códigos de error y datos; `presentation` los traduce. Lo que la app guarda por su cuenta (títulos y notas de las reservas automáticas, «Ruta 1», historial) se sigue guardando en español, porque hay reglas que lo reconocen por su texto. El respaldo no cambia.
6. **Fechas, números, moneda y plurales salen de `Intl` y de los pipes de Angular**, con `es-ES` y `en-GB`.
7. **`DR-18`** (ESLint) impide escribir textos fuera de los diccionarios. `npm run check:texts` comprueba que cada código `ACCOUNT_*` tenga su texto en inglés.

## Alternativas descartadas

| Opción                      | Por qué no                                                                                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@angular/localize`         | Un build por idioma: dos despliegues, dos Service Workers y cambiar de idioma exige otra URL                                                           |
| Transloco o ngx-translate   | Dependencia nueva y JSON que se descarga aparte: hay que precargarlo para usarlo sin conexión, y una clave que falta se ve al ejecutar, no al compilar |
| `ZardI18nService` para todo | Solo cubre los textos de los componentes de Zard. Se conecta al mismo idioma, pero no sirve como diccionario de la app                                 |
| Cambiar sin recargar        | Obliga a que cada texto sea reactivo, también en rutas y constantes. Es el fallo más fácil de cometer, a cambio de ahorrar una recarga                 |

## Consecuencias

- Añadir un idioma es añadirlo a `LANGUAGES` y `LANGUAGE_META`: el compilador señala cada diccionario que falta. `defineTexts` recibe hoy dos argumentos y habría que ampliarlo.
- Los dos idiomas viajan en cada chunk. Con la parte 1, el paquete inicial pasa de 618,84 a unos 624 kB (aviso a 650 kB).
- `DR-18` es una ayuda, no una prueba: no ve una palabra suelta en minúscula ni un texto que llegue de otra capa. Su lista de carpetas pendientes (`TEXT_PENDING`) solo puede encoger y se borra al terminar `TV2-028`.
- El nombre y la descripción del manifiesto de la PWA son únicos por build y siguen en español.
- Un historial en los dos idiomas, o guardar el idioma en la cuenta, exige cambiar el contrato de la API. Queda fuera.
