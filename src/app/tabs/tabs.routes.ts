import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { SessionService } from '../services/session.service';
import { TabsPage } from './tabs.page';

export const routes: Routes = [
  {
    path: 'tabs',
    component: TabsPage,
    canActivate: [() => {
      const session = inject(SessionService);
      const router = inject(Router);
      return session.current().then(value => value ? true : router.createUrlTree(['/login']));
    }],
    children: [
      { path: 'tab1', loadComponent: () => import('../tab1/tab1.page').then(m => m.Tab1Page) },
      { path: 'tab2', loadComponent: () => import('../tab2/tab2.page').then(m => m.Tab2Page) },
      { path: 'tab3', loadComponent: () => import('../tab3/tab3.page').then(m => m.Tab3Page) },
      { path: '', redirectTo: 'tab1', pathMatch: 'full' }
    ]
  }
];
