import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Página provisional para cada destino de la navegación (S01). El título llega por los datos de la ruta. */
@Component({
  selector: 'tr-placeholder-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex max-w-3xl flex-col gap-3 p-6">
      <h1 class="text-3xl font-bold">{{ title() }}</h1>
      <p class="text-muted-foreground">Esta vista se construye en un sprint posterior.</p>
    </section>
  `,
})
export default class PlaceholderPageComponent {
  /** Vinculado desde `data.title` de la ruta (withComponentInputBinding). */
  readonly title = input('');
}
