import { inject } from '@angular/core';
import { CanActivateFn, Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { SupabaseService } from '../services/supabase.service';

/**
 * Protege todas las rutas internas de /admin verificando sesión activa
 * y rol de administrador ('admin' o 'project_admin') en Supabase.
 */
export const adminGuard: CanActivateFn = async (
  _route: ActivatedRouteSnapshot,
  state: RouterStateSnapshot
) => {
  const authService = inject(AuthService);
  const supabaseService = inject(SupabaseService);
  const router = inject(Router);

  // Evitar evaluación de sesión en servidor SSR
  if (typeof window === 'undefined') {
    return true;
  }

  try {
    let user = authService.currentUser();

    if (!user) {
      const session = await supabaseService.getSession();
      if (session?.user) {
        user = session.user;
        authService.currentUser.set(user);
      }
    }

    if (!user) {
      return router.createUrlTree(['/admin/login'], {
        queryParams: { returnUrl: state.url }
      });
    }

    const hasAdminAccess = await authService.verifyAdminAccess(user);
    if (hasAdminAccess) {
      return true;
    }

    return router.createUrlTree(['/admin/login'], {
      queryParams: {
        reason: 'unauthorized',
        returnUrl: state.url
      }
    });
  } catch (err) {
    console.error('Error validando acceso de administrador:', err);
    return router.createUrlTree(['/admin/login']);
  }
};

/**
 * Si el administrador ya tiene una sesión autorizada, redirige directamente
 * desde /admin/login hacia el dashboard de control de proyectos.
 */
export const adminGuestGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const supabaseService = inject(SupabaseService);
  const router = inject(Router);

  if (typeof window === 'undefined') {
    return true;
  }

  try {
    let user = authService.currentUser();
    if (!user) {
      const session = await supabaseService.getSession();
      if (session?.user) {
        user = session.user;
        authService.currentUser.set(user);
      }
    }

    if (user) {
      const hasAdminAccess = await authService.verifyAdminAccess(user);
      if (hasAdminAccess) {
        return router.createUrlTree(['/admin/dashboard']);
      }
    }
  } catch (err) {
    console.error('Error comprobando sesión de admin en login:', err);
  }

  return true;
};
