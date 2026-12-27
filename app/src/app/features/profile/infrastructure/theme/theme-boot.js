/*
 * Arranque síncrono del tema (D-11, ADR-016) y del idioma (ADR-028) antes del primer pintado.
 * Archivo externo (no inline) para cumplir la CSP `script-src 'self'`. Se copia a la raíz del
 * build con angular.json > assets y se carga en el <head> de index.html.
 * Vive en profile/infrastructure/theme porque es la única ubicación con localStorage permitida (DR-13).
 * Debe mantenerse alineado con LocalStorageThemeStore, domain/theme.ts y LocalStorageLanguageStore.
 */
(function () {
  var theme = 'obsidian';
  try {
    if (localStorage.getItem('serbaros_traveler_theme_v1') === 'daylight') theme = 'daylight';
  } catch (e) {
    /* almacenamiento bloqueado: tema por defecto */
  }
  var root = document.documentElement;
  // La app lee su idioma de <html lang>. Sin elección, el de index.html (español).
  try {
    if (localStorage.getItem('serbaros_traveler_language_v1') === 'en') root.lang = 'en';
  } catch (e) {
    /* almacenamiento bloqueado: español */
  }
  var scheme = theme === 'daylight' ? 'light' : 'dark';
  root.setAttribute('data-theme', theme);
  root.classList.toggle('dark', theme === 'obsidian');
  root.style.colorScheme = scheme;
  // Barra del navegador con el fondo del tema elegido (THEME_COLOR en theme.store.ts).
  var metaColorScheme = document.querySelector('meta[name="color-scheme"]');
  if (metaColorScheme) metaColorScheme.setAttribute('content', scheme);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'daylight' ? '#F8FAFC' : '#080D1A');
})();
