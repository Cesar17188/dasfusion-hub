import { Routes } from '@angular/router';
import { LandingPageComponent } from './features/landing/pages/landing-page/landing-page.component';
import { authGuard } from './core/guards/auth.guard';
import { adminGuard, adminGuestGuard } from './core/guards/admin.guard';

export const routes: Routes = [
  {
    path: '',
    component: LandingPageComponent,
    title: 'DASFusion Core - Enterprise Software & AI Engineering'
  },
  {
    path: 'login',
    loadComponent: () => import('./features/auth/pages/login/login.component').then(m => m.LoginComponent),
    title: 'Iniciar Sesión | Portal de Clientes DASFusion'
  },
  {
    path: 'signup',
    loadComponent: () => import('./features/auth/pages/signup/signup.component').then(m => m.SignupComponent),
    title: 'Crear Cuenta de Cliente | DASFusion Hub'
  },
  {
    path: 'auth/callback',
    loadComponent: () => import('./features/auth/pages/callback/callback.component').then(m => m.AuthCallbackComponent),
    title: 'Autenticando | DASFusion Hub'
  },
  {
    path: 'portal',
    canActivate: [authGuard],
    loadComponent: () => import('./portal/layout/portal-layout.component').then(m => m.PortalLayoutComponent),
    children: [
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full'
      },
      {
        path: 'dashboard',
        loadComponent: () => import('./portal/pages/dashboard/portal-dashboard.component').then(m => m.PortalDashboardComponent),
        title: 'Dashboard de Proyectos | DASFusion Portal'
      },
      {
        path: 'projects',
        loadComponent: () => import('./portal/pages/projects/portal-projects.component').then(m => m.PortalProjectsComponent),
        title: 'Administrar Proyectos | DASFusion Portal'
      },
      {
        path: 'kanban',
        loadComponent: () => import('./portal/pages/kanban/portal-kanban.component').then(m => m.PortalKanbanComponent),
        title: 'Tablero Kanban de Fases | DASFusion Portal'
      },
      {
        path: 'estimator',
        loadComponent: () => import('./portal/pages/estimator/portal-estimator.component').then(m => m.PortalEstimatorComponent),
        title: 'Cotizador & Estimación | DASFusion Portal'
      },
      {
        path: 'settings',
        loadComponent: () => import('./portal/pages/settings/portal-settings.component').then(m => m.PortalSettingsComponent),
        title: 'Configuración de Cuenta & Privacidad | DASFusion Portal'
      }
    ]
  },
  {
    path: 'admin/login',
    canActivate: [adminGuestGuard],
    loadComponent: () => import('./admin/pages/login/admin-login.component').then(m => m.AdminLoginComponent),
    title: 'Acceso Administrativo | DASFusion Admin'
  },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () => import('./admin/layout/admin-layout.component').then(m => m.AdminLayoutComponent),
    children: [
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full'
      },
      {
        path: 'dashboard',
        loadComponent: () => import('./admin/pages/dashboard/admin-dashboard.component').then(m => m.AdminDashboardComponent),
        title: 'Control de Clientes y Proyectos | DASFusion Admin'
      },
      {
        path: 'kanban',
        loadComponent: () => import('./admin/pages/kanban/admin-project-kanban.component').then(m => m.AdminProjectKanbanComponent),
        title: 'Tablero Kanban de Proyectos | DASFusion Admin'
      },
      {
        path: 'projects/:id/kanban',
        loadComponent: () => import('./admin/pages/kanban/admin-project-kanban.component').then(m => m.AdminProjectKanbanComponent),
        title: 'Avance del Proyecto en Kanban | DASFusion Admin'
      },
      {
        path: 'collaborators',
        loadComponent: () => import('./admin/pages/collaborators/admin-collaborators.component').then(m => m.AdminCollaboratorsComponent),
        title: 'Control de Colaboradores | DASFusion Admin'
      }
    ]
  },
  {
    path: '**',
    redirectTo: ''
  }
];

