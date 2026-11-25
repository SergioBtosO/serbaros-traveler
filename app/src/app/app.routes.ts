import type { Routes } from '@angular/router';
import { NAV_ITEMS } from './core/shell/nav-items';

/** Rutas lazy. En S01 todas apuntan a la página provisional; cada feature aportará las suyas. */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inicio' },
  ...NAV_ITEMS.map((item) => ({
    path: item.path,
    title: `${item.label} · Traveler`,
    data: { title: item.label },
    loadComponent: () => import('./core/shell/placeholder-page.component'),
  })),
  { path: '**', redirectTo: 'inicio' },
];
