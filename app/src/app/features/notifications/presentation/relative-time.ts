/**
 * Formato relativo de fechas en la actividad (legacy `fmtWhen`, m3).
 * < 1 min: «ahora»; < 60 min: «hace N min»; < 24 h: «hace N h»; resto: fecha corta es-ES.
 */
export function formatRelativeWhen(iso: string, nowIso: string): string {
  const date = new Date(iso);
  const now = new Date(nowIso);
  if (Number.isNaN(date.getTime()) || Number.isNaN(now.getTime())) return '';
  const mins = Math.round((now.getTime() - date.getTime()) / 60_000);
  if (mins < 1) return 'ahora';
  if (mins < 60) return `hace ${mins} min`;
  if (mins < 1440) return `hace ${Math.round(mins / 60)} h`;
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}
