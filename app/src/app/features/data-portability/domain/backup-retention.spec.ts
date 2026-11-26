import { backupsToPrune, BACKUPS_KEPT_PER_REASON, nextToPrune } from './backup-retention';

const b = (id: string, day: number, reason: string) => ({
  id,
  reason,
  createdAt: `2026-11-${String(day).padStart(2, '0')}T10:00:00.000Z`,
});

describe('Retención de respaldos locales (m8)', () => {
  it('conserva los N más recientes de cada motivo y poda solo los sobrantes', () => {
    const list = [
      ...Array.from({ length: 7 }, (_, i) => b(`imp${i}`, i + 1, 'pre-import')),
      b('mig', 1, 'pre-migration'),
    ];
    expect(BACKUPS_KEPT_PER_REASON).toBe(5);
    expect(backupsToPrune(list).sort()).toEqual(['imp0', 'imp1']);
  });

  it('una racha de importaciones no se lleva el respaldo previo a la migración', () => {
    const list = [
      b('mig', 1, 'pre-migration'),
      ...Array.from({ length: 20 }, (_, i) => b(`imp${i}`, i + 2, 'pre-import')),
    ];
    expect(backupsToPrune(list)).not.toContain('mig');
  });

  it('avisa de cuál se borrará con el siguiente del mismo motivo', () => {
    const four = Array.from({ length: 4 }, (_, i) => b(`r${i}`, i + 1, 'pre-restore'));
    expect(nextToPrune(four, 'pre-restore')).toBeNull();
    const five = [...four, b('r4', 9, 'pre-restore')];
    expect(nextToPrune(five, 'pre-restore')).toBe('r0');
  });
});
