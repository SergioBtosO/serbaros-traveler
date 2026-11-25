# ADR-002: Angular + Zard UI real instalado por CLI

- **Estado:** Propuesto

## Contexto
El legacy usa Custom Elements nativos (`registerTravelerTailAdminV33Components`) que estampan `<template>`. No usa Angular ni Zard, y no tiene tokens `--z-*` (02 §2.2). El comentario "TAILADMIN ANGULAR" (l. 1511) es engañoso.

## Decisión
- Se reconstruye todo con componentes **standalone de Angular** (20+, recomendado 21+), en TypeScript strict y con el router lazy por feature.
- **Zard UI** se instala de forma selectiva con `zard-cli` según la matriz feature → componente (TV1-005). Las composiciones de marca van en `shared/ui`; los componentes Zard no se duplican.
- Las plantillas `tpl-app-*` se usan solo como referencia de marcado y de estilo.
- El componente `map` de Zard no se instala en S01. Se adopta o no según el spike de ADR-004. Si se queda D3, el mapa es una excepción justificada a esta regla.
- Las versiones exactas (Angular, Node, Zard, gestor de paquetes) se fijan en un ADR-0xx en S01, con lockfile.

## Alternativas
1. Portar los Custom Elements tal cual: no hay ciclo de vida, encapsulación ni pruebas.
2. Otra librería de UI (Material, PrimeNG): contradice el stack normativo.
3. Instalar todo el catálogo Zard: añade peso y superficie de mantenimiento.

## Consecuencias
- (+) UI accesible, testeable y alineada con Hexagonal (la presentación solo invoca casos de uso).
- (−) Hay que mapear visualmente TailAdmin → Zard. Existe riesgo de cambios en la API de Zard, que se mitiga con los wrappers y las versiones fijadas.

## Requiere aprobación del PO
**No** (decisión técnica). Se informa de la matriz de componentes en S00.
