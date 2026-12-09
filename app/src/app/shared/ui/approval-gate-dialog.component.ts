import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircle, lucideCircleCheck, lucideRocket } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import type {
  ApprovalGateCheckKey,
  ApprovalGateSnapshot,
} from '@/shared/kernel/application/approval-gate';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';

export type { ApprovalGateCheckKey, ApprovalGateSnapshot };

const CHECK_COPY: Record<
  ApprovalGateCheckKey,
  {
    readonly label: string;
    readonly description: string;
    readonly review: string;
    readonly link: readonly string[];
  }
> = {
  routeApproved: {
    label: '1. Ruta definida',
    description: 'Verifica las paradas, noches y transportes de la ruta de agenda.',
    review: 'Revisar en Planificador',
    link: ['planificador', 'rutas'],
  },
  budgetApproved: {
    label: '2. Presupuesto estimado',
    description: 'Estilo, moneda y cálculo por persona revisados antes de reservar.',
    review: 'Revisar presupuesto',
    link: ['planificador', 'presupuesto'],
  },
  membersConfirmed: {
    label: '3. Integrantes confirmados',
    description: 'Quién viaja y desde dónde sale cada persona para repartir costes.',
    review: 'Revisar integrantes',
    link: ['integrantes'],
  },
};

const CHECKS: readonly ApprovalGateCheckKey[] = [
  'routeApproved',
  'budgetApproved',
  'membersConfirmed',
];

@Component({
  selector: 'tr-approval-gate-dialog',
  imports: [...ZardDialogImports, ConfirmDialogComponent, NgIcon, RouterLink, ZardButtonComponent],
  viewProviders: [provideIcons({ lucideCircle, lucideCircleCheck, lucideRocket })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './approval-gate-dialog.component.html',
})
export class ApprovalGateDialogComponent {
  readonly visible = model(false);
  readonly tripId = input.required<string>();
  readonly snapshot = input<ApprovalGateSnapshot | null>(null);
  readonly busy = input(false);

  readonly toggleCheck = output<{
    readonly check: ApprovalGateCheckKey;
    readonly value: boolean;
  }>();
  readonly approved = output<void>();

  protected readonly checks = CHECKS;
  protected readonly copy = CHECK_COPY;
  protected readonly confirmOpen = signal(false);
  protected readonly datesWarning = signal(false);

  protected readonly missing = computed(() => {
    const snap = this.snapshot();
    if (!snap) return CHECKS;
    return CHECKS.filter((c) => !snap[c]);
  });

  protected readonly missingText = computed(() => {
    const miss = this.missing().map((c) => `«${CHECK_COPY[c].label.slice(3)}»`);
    const list = miss.length > 1 ? `${miss.slice(0, -1).join(', ')} y ${miss.at(-1)}` : miss[0];
    return `Falta${miss.length > 1 ? 'n' : ''} ${list}. Al aprobar se marcarán los tres y, si aún no hay reservas, se generarán desde la ruta de agenda.`;
  });

  protected isDone(check: ApprovalGateCheckKey): boolean {
    return this.snapshot()?.[check] ?? false;
  }

  protected badge(check: ApprovalGateCheckKey): string {
    const snap = this.snapshot();
    if (!snap) return '—';
    if (check === 'routeApproved') return `${snap.stopsCount} paradas • ${snap.legsCount} tramos`;
    if (check === 'budgetApproved') return snap.estimateLabel;
    return `${snap.confirmedCount} confirmados`;
  }

  protected description(check: ApprovalGateCheckKey): string {
    const snap = this.snapshot();
    if (check === 'routeApproved' && snap?.routeName) {
      return `Ruta elegida: «${snap.routeName}». Verifica sus paradas, noches y transportes.`;
    }
    return CHECK_COPY[check].description;
  }

  protected link(check: ApprovalGateCheckKey): string[] {
    return ['/viajes', this.tripId(), ...CHECK_COPY[check].link];
  }

  protected onToggle(check: ApprovalGateCheckKey): void {
    this.toggleCheck.emit({ check, value: !this.isDone(check) });
  }

  protected onApprove(): void {
    const snap = this.snapshot();
    if (!snap?.hasDates) {
      this.datesWarning.set(true);
      return;
    }
    this.datesWarning.set(false);
    if (this.missing().length) this.confirmOpen.set(true);
    else this.approved.emit();
  }
}
