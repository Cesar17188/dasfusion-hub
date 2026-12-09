import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { AdminService } from '../../core/services/admin.service';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './admin-layout.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminLayoutComponent implements OnInit {
  readonly authService = inject(AuthService);
  readonly adminService = inject(AdminService);

  readonly isMobileMenuOpen = signal(false);

  ngOnInit(): void {
    this.adminService.loadAllData();
  }

  toggleMobileMenu(): void {
    this.isMobileMenuOpen.update(v => !v);
  }

  closeMobileMenu(): void {
    this.isMobileMenuOpen.set(false);
  }

  async refreshAll(): Promise<void> {
    await this.adminService.loadAllData();
    this.adminService.showToast('Datos sincronizados con Supabase.');
  }

  async logout(): Promise<void> {
    await this.authService.signOut('/admin/login');
  }
}
