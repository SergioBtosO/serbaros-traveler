import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ZardButtonComponent } from '@/shared/components/button';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { UploadNotice } from '../application/upload-ports';
import { UploadStore } from './upload.store';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const countAttachments = (n: number) => count(n, 'adjunto', 'adjuntos');

/**
 * «Subir a tu cuenta» (TV2-023; 03, §5): enseña qué sube, qué se queda y qué hay que arreglar, pregunta por
 * los datos delicados y envía el viaje. El original se queda en el dispositivo, en solo lectura (`D-94`).
 */
@Component({
  selector: 'tr-upload-page',
  imports: [NgTemplateOutlet, RouterLink, ZardButtonComponent],
  providers: [UploadStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './upload.page.html',
})
export class UploadPage {
  protected readonly store = inject(UploadStore);
  private readonly accounts = inject(AccountTrips);
  private readonly router = inject(Router);
  protected readonly tripId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => (params.get('tripId') ?? '') as TripId)),
    { initialValue: '' as TripId },
  );
  /** Con sesión y conexión. */
  protected readonly available = signal(false);

  /** El viaje entero, con lo que aún no está marcado. */
  private readonly bundle = computed(() => this.store.review()?.snapshot.bundle);
  protected readonly title = computed(() => this.bundle()?.trip.definition.title ?? 'tu viaje');
  protected readonly members = computed(() =>
    (this.bundle()?.trip.members ?? []).filter((m) => m.status !== 'inactive'),
  );
  protected readonly people = computed(() => this.bundle()?.personalData.length ?? 0);
  protected readonly codes = computed(
    () => this.bundle()?.bookingItems.filter((item) => item.code).length ?? 0,
  );
  protected readonly contents = computed(() => {
    const bundle = this.bundle();
    if (!bundle) return [];
    const { trip, plan } = bundle;
    const stops = plan.routes.reduce((total, route) => total + route.stops.length, 0);
    const contributions = bundle.commonFund?.contributions.length ?? 0;
    // Lo que no tiene, sobra en la lista.
    const some = (n: number, one: string, many: string) => (n ? [count(n, one, many)] : []);
    return [
      ...some(trip.members.length, 'integrante', 'integrantes'),
      `${count(plan.routes.length, 'ruta', 'rutas')} con ${count(stops, 'parada', 'paradas')}`,
      ...some(bundle.bookingItems.length, 'reserva o gasto', 'reservas y gastos'),
      ...some(bundle.agendaEntries.length, 'entrada de la agenda', 'entradas de la agenda'),
      ...some(bundle.experiences.length, 'experiencia', 'experiencias'),
      ...some(bundle.payments.length, 'pago', 'pagos'),
      ...some(contributions, 'aporte al fondo', 'aportes al fondo'),
    ];
  });

  protected readonly sendingText = computed(() => {
    const progress = this.store.progress();
    return progress ? `Preparando ${progress.done + 1} de ${progress.total}…` : 'Subiendo…';
  });
  /** Cómo van los adjuntos de un viaje que ya está en la cuenta. */
  protected readonly filesText = computed((): readonly string[] => {
    const progress = this.store.progress();
    if (this.store.sendingFiles()) {
      return [
        progress ? `Enviando el adjunto ${progress.done + 1} de ${progress.total}…` : 'Enviando…',
        'Si cierras la página, podrás seguir después desde el menú del viaje, en «Subir los adjuntos».',
      ];
    }
    const lines: string[] = [];
    const report = this.store.report();
    const missing = this.store.missing();
    const some = (n: number, line: string) => n && lines.push(line);
    if (report) {
      some(report.sent, `${countAttachments(report.sent)} en tu cuenta.`);
      some(
        report.failed,
        `${countAttachments(report.failed)} sin enviar. ${report.error?.message ?? ''}`,
      );
      some(
        report.unreadable,
        `${countAttachments(report.unreadable)} sin subir, porque su archivo no se puede leer en este dispositivo.`,
      );
    } else if (missing) {
      lines.push(
        missing.missing
          ? `${count(missing.missing, 'adjunto de este dispositivo no está', 'adjuntos de este dispositivo no están')} en la cuenta. Se añaden sin cambiar los que ya tenga.`
          : 'No falta ningún adjunto que se pueda enviar desde aquí.',
      );
    }
    const payments = report?.payments ?? missing?.payments ?? 0;
    some(
      payments,
      `${count(payments, 'recibo de un pago se queda', 'recibos de pagos se quedan')} en el original de este dispositivo: solo se pueden subir a la vez que el viaje.`,
    );
    return lines;
  });
  protected readonly canSendFiles = computed(() => {
    if (this.store.sendingFiles()) return false;
    const report = this.store.report();
    return report ? report.failed > 0 : (this.store.missing()?.missing ?? 0) > 0;
  });

  constructor() {
    effect(() => {
      if (this.tripId()) untracked(() => this.open());
    });
  }

  protected open(): void {
    this.available.set(this.accounts.signedIn() && !this.accounts.copying());
    if (this.available()) void this.store.open(this.tripId());
  }

  protected signedIn(): boolean {
    return this.accounts.signedIn();
  }

  protected countAttachments = countAttachments;

  protected isChecked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected chooseMe(event: Event): void {
    this.store.memberId.set((event.target as HTMLSelectElement).value || null);
  }

  protected async uploadCopy(): Promise<void> {
    const id = await this.store.copy();
    if (id) await this.router.navigate(['/subir', id]);
  }

  protected noticeText({ code, count: n }: UploadNotice): string {
    if (code === 'LEGACY_FUND_ORPHANS') {
      return `${count(n, 'aporte antiguo no se importó', 'aportes antiguos no se importaron')} en su día, porque su autor ya no estaba en el viaje.`;
    }
    if (code === 'STOP_REFERENCES_BROKEN') {
      return `${count(n, 'dato cita', 'datos citan')} una parada que ya no existe. Se han conservado.`;
    }
    return 'La cuenta ha guardado el viaje con algún aviso.';
  }
}
