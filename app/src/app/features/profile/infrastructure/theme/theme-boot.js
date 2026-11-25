/*
 * Arranque síncrono del tema antes del primer pintado (D-11, ADR-016).
 * Archivo externo (no inline) para cumplir la CSP `script-src 'self'`. Se copia a la raíz del
 * build con angular.json > assets y se carga en el <head> de index.html.
 * Vive en profile/infrastructure/theme porque es la única ubicación con localStorage permitida (DR-13).
 * Debe mantenerse alineado con LocalStorageThemeStore y con domain/theme.ts (lo comprueba un test).
 */
(function () {
  var theme = 'obsidian';
  try {
    if (localStorage.getItem('serbaros_traveler_theme_v1') === 'daylight') theme = 'daylight';
  } catch (e) {
    /* almacenamiento bloqueado: tema por defecto */
  }
  var root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.classList.toggle('dark', theme === 'obsidian');
})();
