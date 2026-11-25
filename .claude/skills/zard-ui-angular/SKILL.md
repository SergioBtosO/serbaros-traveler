---
name: zard-ui-angular
description: Integra y compone componentes oficiales zard/ui en Traveler.
---
# Zard UI Angular
Consulta docs oficiales actuales antes de usar APIs. Usa siempre la versión fijada en ADR-021 (`npx zard-cli@1.13.1 …`), nunca `@latest`. Inicializa con `npx zard-cli@1.13.1 init` en modo Angular Application. Revisa `components.json`, `provideZard()`, aliases, Tailwind CSS v4 y tokens. Añade componentes selectivamente con `npx zard-cli@1.13.1 add ...` (dentro de `app/`, ADR-022) y revisa el diff. Usa imports standalone reales. No confundas tokens CSS o Custom Elements del prototipo con Zard UI. Mantén wrappers de marca pequeños, accesibilidad, foco, teclado y temas obsidian/daylight. No sobrescribas CSS interno globalmente.
