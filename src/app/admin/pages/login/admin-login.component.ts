import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-admin-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-login.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminLoginComponent implements OnInit {
  private fb = inject(FormBuilder);
  readonly authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly isSubmitting = signal(false);
  readonly isGoogleLoading = signal(false);
  readonly isResettingPassword = signal(false);
  readonly showPassword = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly unauthorizedNotice = signal(false);

  readonly loginForm: FormGroup = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  ngOnInit(): void {
    const reason = this.route.snapshot.queryParams['reason'];
    if (reason === 'unauthorized') {
      this.unauthorizedNotice.set(true);
      this.errorMessage.set(
        'La sesión actual no cuenta con permisos de Administrador o Administrador de Proyectos. Inicia sesión con una cuenta autorizada.'
      );
    }
  }

  togglePasswordVisibility(): void {
    this.showPassword.update(val => !val);
  }

  async switchAccount(): Promise<void> {
    await this.authService.signOut('/admin/login');
    this.unauthorizedNotice.set(false);
    this.errorMessage.set(null);
  }

  async onSubmit(): Promise<void> {
    if (this.loginForm.invalid || this.isSubmitting()) return;

    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.unauthorizedNotice.set(false);

    const { email, password } = this.loginForm.value;

    try {
      const authData = await this.authService.signInWithEmail(String(email).trim(), String(password));
      const hasAdminAccess = await this.authService.verifyAdminAccess(authData.user);

      if (!hasAdminAccess) {
        await this.authService.signOut('/admin/login');
        this.errorMessage.set(
          'Acceso denegado: tu cuenta no tiene rol de Administrador ni de Administrador de Proyectos. Solicita la asignación de rol en el panel de colaboradores.'
        );
        return;
      }

      const rawReturnUrl = this.route.snapshot.queryParams['returnUrl'];
      const targetUrl =
        typeof rawReturnUrl === 'string' && rawReturnUrl.startsWith('/admin') && !rawReturnUrl.startsWith('/admin/login')
          ? rawReturnUrl
          : '/admin/dashboard';

      await this.router.navigateByUrl(targetUrl);
    } catch (err: unknown) {
      const errorObj = err as { message?: string; status?: number } | null;
      console.error('Admin login error:', errorObj?.message || err);

      let message = 'No se pudo iniciar sesión. Verifica tus credenciales administrativas.';
      if (errorObj?.message?.includes('Invalid login credentials')) {
        message =
          'Supabase rechazó el correo o contraseña. Verifica que la contraseña coincida en Supabase Authentication > Users (o ingresa con Google si tu cuenta fue creada con Google).';
      } else if (errorObj?.message?.includes('Email not confirmed')) {
        message =
          'Tu correo electrónico aún no está confirmado en Supabase. Confirma el usuario en Authentication > Users.';
      }
      this.errorMessage.set(message);
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async onGoogleAdminLogin(): Promise<void> {
    if (this.isGoogleLoading() || this.isSubmitting()) return;

    this.isGoogleLoading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    try {
      await this.authService.signInWithGoogle('/admin/dashboard');
    } catch (err: unknown) {
      const errorObj = err as { message?: string } | null;
      this.errorMessage.set(
        errorObj?.message || 'No se pudo iniciar sesión con Google. Verifica que el proveedor esté habilitado en Supabase.'
      );
      this.isGoogleLoading.set(false);
    }
  }

  async onResetPassword(): Promise<void> {
    const emailControl = this.loginForm.get('email');
    emailControl?.markAsTouched();

    if (!emailControl || emailControl.invalid) {
      this.errorMessage.set('Escribe primero tu correo administrativo válido para enviar el enlace de restablecimiento.');
      return;
    }

    this.isResettingPassword.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    try {
      await this.authService.sendPasswordResetEmail(String(emailControl.value).trim(), '/admin/login');
      this.successMessage.set(
        `Hemos enviado un enlace de recuperación a ${String(emailControl.value).trim().toLowerCase()}. Revisa tu bandeja de entrada.`
      );
    } catch (err: unknown) {
      const errorObj = err as { message?: string } | null;
      this.errorMessage.set(errorObj?.message || 'No se pudo enviar el correo de recuperación.');
    } finally {
      this.isResettingPassword.set(false);
    }
  }
}
