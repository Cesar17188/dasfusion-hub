import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminService } from '../../../core/services/admin.service';
import { Collaborator } from '../../../core/models/database.types';
import { CollaboratorRole, CollaboratorStatus } from '../../../core/models/admin.model';

@Component({
  selector: 'app-admin-collaborators',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './admin-collaborators.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminCollaboratorsComponent {
  readonly adminService = inject(AdminService);
  private fb = inject(FormBuilder);

  // Filtros
  readonly searchQuery = signal('');
  readonly roleFilter = signal<string>('all');
  readonly statusFilter = signal<string>('all');

  // Estados de interacción
  readonly isModalOpen = signal(false);
  readonly editingCollaboratorId = signal<string | null>(null);
  readonly isSaving = signal(false);
  readonly updatingRoleId = signal<string | null>(null);
  readonly formError = signal<string | null>(null);

  readonly collaboratorForm: FormGroup = this.fb.group({
    full_name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    phone: [''],
    professional_title: ['Desarrollador Full Stack', Validators.required],
    specialty: ['Fullstack Engineering'],
    role: ['developer', Validators.required],
    status: ['active', Validators.required],
    skills_text: ['Angular, TypeScript, Supabase'],
    notes: ['']
  });

  readonly filteredCollaborators = computed<Collaborator[]>(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const role = this.roleFilter();
    const status = this.statusFilter();

    return this.adminService.collaborators().filter(c => {
      const matchRole = role === 'all' || c.role === role;
      const matchStatus = status === 'all' || c.status === status;
      const matchQuery =
        !q ||
        c.full_name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.professional_title?.toLowerCase().includes(q) ?? false) ||
        (c.specialty?.toLowerCase().includes(q) ?? false) ||
        (c.skills?.some(s => s.toLowerCase().includes(q)) ?? false);

      return matchRole && matchStatus && matchQuery;
    });
  });

  readonly assignedProjectsCount = computed<Map<string, number>>(() => {
    const counts = new Map<string, number>();
    for (const p of this.adminService.projects()) {
      if (p.assignedCollaboratorId) {
        counts.set(p.assignedCollaboratorId, (counts.get(p.assignedCollaboratorId) ?? 0) + 1);
      }
    }
    return counts;
  });

  getAssignedCount(collaboratorId: string): number {
    return this.assignedProjectsCount().get(collaboratorId) ?? 0;
  }

  openCreateModal(): void {
    this.editingCollaboratorId.set(null);
    this.formError.set(null);
    this.collaboratorForm.reset({
      full_name: '',
      email: '',
      phone: '',
      professional_title: 'Desarrollador Full Stack',
      specialty: 'Fullstack Engineering',
      role: 'developer',
      status: 'active',
      skills_text: 'Angular, TypeScript, Supabase',
      notes: ''
    });
    this.isModalOpen.set(true);
  }

  openEditModal(collab: Collaborator): void {
    this.editingCollaboratorId.set(collab.id);
    this.formError.set(null);
    this.collaboratorForm.reset({
      full_name: collab.full_name,
      email: collab.email,
      phone: collab.phone ?? '',
      professional_title: collab.professional_title ?? 'Desarrollador Full Stack',
      specialty: collab.specialty ?? '',
      role: collab.role,
      status: collab.status,
      skills_text: (collab.skills ?? []).join(', '),
      notes: collab.notes ?? ''
    });
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.editingCollaboratorId.set(null);
    this.formError.set(null);
  }

  setFormRole(role: CollaboratorRole): void {
    this.collaboratorForm.patchValue({ role });
  }

  async saveCollaborator(): Promise<void> {
    if (this.collaboratorForm.invalid || this.isSaving()) return;

    this.isSaving.set(true);
    this.formError.set(null);

    const raw = this.collaboratorForm.value;
    const skills = String(raw.skills_text || '')
      .split(',')
      .map((s: string) => s.trim())
      .filter(Boolean);

    const payload = {
      full_name: String(raw.full_name).trim(),
      email: String(raw.email).trim().toLowerCase(),
      phone: raw.phone ? String(raw.phone).trim() : null,
      professional_title: raw.professional_title ? String(raw.professional_title).trim() : null,
      specialty: raw.specialty ? String(raw.specialty).trim() : null,
      role: raw.role as CollaboratorRole,
      status: raw.status as CollaboratorStatus,
      skills,
      notes: raw.notes ? String(raw.notes).trim() : null
    };

    try {
      const editId = this.editingCollaboratorId();
      if (editId) {
        await this.adminService.updateCollaborator(editId, payload);
      } else {
        await this.adminService.createCollaborator(payload);
      }
      this.closeModal();
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string } | null;
      if (e?.code === '23505' || e?.message?.includes('duplicate key')) {
        this.formError.set('Ya existe un colaborador registrado con ese correo electrónico.');
      } else {
        this.formError.set(
          e?.message || 'No se pudo guardar el colaborador en Supabase. Verifica que la migración esté ejecutada.'
        );
      }
    } finally {
      this.isSaving.set(false);
    }
  }

  async onChangeRole(collab: Collaborator, newRole: CollaboratorRole): Promise<void> {
    if (collab.role === newRole || this.updatingRoleId()) return;

    this.updatingRoleId.set(collab.id);
    try {
      await this.adminService.changeCollaboratorRole(collab, newRole);
    } catch {
      this.adminService.showToast('No se pudo actualizar el rol en Supabase.', 'error');
    } finally {
      this.updatingRoleId.set(null);
    }
  }

  async deleteCollaborator(collab: Collaborator): Promise<void> {
    if (typeof window !== 'undefined' && !window.confirm(`¿Eliminar al colaborador "${collab.full_name}" de Supabase?`)) {
      return;
    }

    try {
      await this.adminService.deleteCollaborator(collab.id);
    } catch {
      this.adminService.showToast('No se pudo eliminar el colaborador.', 'error');
    }
  }

  getStatusMeta(status: CollaboratorStatus): { label: string; classes: string } {
    switch (status) {
      case 'active':
        return { label: 'Activo', classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' };
      case 'on_leave':
        return { label: 'En Permiso', classes: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
      case 'inactive':
        return { label: 'Inactivo', classes: 'bg-surface-container-highest text-on-surface-variant border-outline-variant/50' };
    }
  }

  getInitials(name: string): string {
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map(n => n[0])
      .join('')
      .toUpperCase() || 'DF';
  }
}
