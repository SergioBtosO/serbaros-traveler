# ADR-003: Tailwind CSS v4 y tokens centralizados

- **Estado:** Aceptado por el PO el 25-nov-2026 (decisión D-19). Ver `docs/agent-work/S00-decisiones-po.md`.

## Contexto
El legacy incrusta Tailwind 3.4.19 compilado, cuatro bloques CSS propios y 341 `!important`. El tema usa 12 variables `--tr-*` y 218 selectores `data-theme="daylight"` (02 §2.2, §7.5).

## Decisión
- Tailwind v4 se integra mediante `zard-cli init`.
- Los tokens `--tr-*` y los del Manual de marca se definen **una vez** en la hoja de tema (`@theme`), con los temas `obsidian` (por defecto) y `daylight` (RN-70).
- El tema se aplica antes del primer render, leyendo `ThemePreferenceStore` (ADR-009).
- Sin `!important` masivos ni overrides globales de Zard.

## Alternativas
1. Mantener Tailwind 3: incompatible con el init de Zard.
2. CSS propio sin Tailwind: contradice el stack.

## Consecuencias
- (+) Un único origen de tokens y temas sin parpadeo.
- (−) La paridad visual exige revisar el contraste en los dos temas.

## Requiere aprobación del PO
**No**, salvo que se cambie la paleta respecto al Manual de marca.
