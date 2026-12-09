import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminService } from '../../../core/services/admin.service';
import { AdminClientSummary, AdminProjectView } from '../../../core/models/admin.model';
import { ProjectPhase, ProjectPriority } from '../../../core/models/client-project.model';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminDashboardComponent {
  readonly adminService = inject(AdminService);
  private fb = inject(FormBuilder);
  private router = inject(Router);

  // Filtros reactivos
  readonly clientSearch = signal('');
  readonly projectSearch = signal('');
  readonly selectedClientId = signal<string | null>(null);
  readonly phaseFilter = signal<string>('all');

  // Modal Crear / Editar Proyecto
  readonly isProjectModalOpen = signal(false);
  readonly editingProjectId = signal<string | null>(null);
  readonly isSavingProject = signal(false);
  readonly projectFormError = signal<string | null>(null);

  readonly projectForm: FormGroup = this.fb.group({
    title: ['', [Validators.required, Validators.minLength(3)]],
    description: ['', [Validators.required, Validators.minLength(5)]],
    user_id: [''],
    assigned_collaborator_id: [''],
    status: ['discovery', Validators.required],
    priority: ['high', Validators.required],
    budget: [0, [Validators.min(0)]],
    progress_percentage: [15, [Validators.min(0), Validators.max(100)]],
    tech_stack_text: ['Angular, TypeScript, Supabase'],
    live_url: [''],
    start_date: [new Date().toISOString().split('T')[0]],
    target_delivery_date: [this.getFutureDate(45)]
  });

  readonly filteredClients = computed<AdminClientSummary[]>(() => {
    const q = this.clientSearch().toLowerCase().trim();
    if (!q) return this.adminService.clients();
    return this.adminService.clients().filter(
      c =>
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.companyOrTitle.toLowerCase().includes(q)
    );
  });

  readonly selectedClient = computed<AdminClientSummary | null>(() => {
    const id = this.selectedClientId();
    if (!id) return null;
    return this.adminService.clients().find(c => c.id === id) ?? null;
  });

  readonly filteredProjects = computed<AdminProjectView[]>(() => {
    const clientId = this.selectedClientId();
    const phase = this.phaseFilter();
    const q = this.projectSearch().toLowerCase().trim();

    return this.adminService.projects().filter(p => {
      const matchClient = !clientId || p.clientId === clientId;
      const matchPhase = phase === 'all' || p.phase === phase;
      const matchQuery =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q) ||
        p.clientCompany.toLowerCase().includes(q) ||
        p.techStack.some(t => t.toLowerCase().includes(q));

      return matchClient && matchPhase && matchQuery;
    });
  });

  readonly clientProfileOptions = computed(() => {
    return this.adminService.profiles().filter(p => !p.role || p.role === 'client');
  });

  selectClient(clientId: string | null): void {
    if (this.selectedClientId() === clientId) {
      this.selectedClientId.set(null);
    } else {
      this.selectedClientId.set(clientId);
    }
  }

  openProjectKanban(projectId: string): void {
    this.router.navigate(['/admin/projects', projectId, 'kanban']);
  }

  openCreateProjectModal(): void {
    this.editingProjectId.set(null);
    this.projectFormError.set(null);

    const activeClient = this.selectedClient();
    const preselectedUserId = activeClient?.source === 'profile' ? activeClient.id : '';

    this.projectForm.reset({
      title: '',
      description: '',
      user_id: preselectedUserId,
      assigned_collaborator_id: '',
      status: 'discovery',
      priority: 'high',
      budget: 0,
      progress_percentage: 15,
      tech_stack_text: 'Angular, TypeScript, Supabase',
      live_url: '',
      start_date: new Date().toISOString().split('T')[0],
      target_delivery_date: this.getFutureDate(45)
    });
    this.isProjectModalOpen.set(true);
  }

  openEditProjectModal(project: AdminProjectView, event: Event): void {
    event.stopPropagation();
    this.editingProjectId.set(project.id);
    this.projectFormError.set(null);
    this.projectForm.reset({
      title: project.title,
      description: project.description,
      user_id: project.userId ?? '',
      assigned_collaborator_id: project.assignedCollaboratorId ?? '',
      status: project.phase,
      priority: project.priority,
      budget: project.budget,
      progress_percentage: project.progressPercentage,
      tech_stack_text: project.techStack.join(', '),
      live_url: project.liveUrl ?? '',
      start_date: project.startDate,
      target_delivery_date: project.targetDeliveryDate
    });
    this.isProjectModalOpen.set(true);
  }

  closeProjectModal(): void {
    this.isProjectModalOpen.set(false);
    this.editingProjectId.set(null);
    this.projectFormError.set(null);
  }

  async saveProject(): Promise<void> {
    if (this.projectForm.invalid || this.isSavingProject()) return;

    this.isSavingProject.set(true);
    this.projectFormError.set(null);

    const raw = this.projectForm.value;
    const techStack = String(raw.tech_stack_text || '')
      .split(',')
      .map((s: string) => s.trim())
      .filter(Boolean);

    const payload = {
      title: String(raw.title).trim(),
      description: String(raw.description).trim(),
      user_id: raw.user_id || null,
      assigned_collaborator_id: raw.assigned_collaborator_id || null,
      status: raw.status as ProjectPhase,
      priority: raw.priority as ProjectPriority,
      budget: Number(raw.budget || 0),
      progress_percentage: Number(raw.progress_percentage || 0),
      tech_stack: techStack,
      live_url: raw.live_url ? String(raw.live_url).trim() : null,
      start_date: raw.start_date || null,
      target_delivery_date: raw.target_delivery_date || null
    };

    try {
      const editId = this.editingProjectId();
      if (editId) {
        await this.adminService.updateProject(editId, payload);
        this.adminService.showToast('Proyecto actualizado correctamente.');
      } else {
        await this.adminService.createProject(payload);
      }
      this.closeProjectModal();
    } catch (err: unknown) {
      const e = err as { message?: string } | null;
      this.projectFormError.set(
        e?.message || 'No se pudo guardar el proyecto en Supabase. Verifica la conexión y permisos RLS.'
      );
    } finally {
      this.isSavingProject.set(false);
    }
  }

  async deleteProject(project: AdminProjectView, event: Event): Promise<void> {
    event.stopPropagation();
    if (typeof window !== 'undefined' && !window.confirm(`¿Eliminar el proyecto "${project.title}" y todas sus tareas Kanban?`)) {
      return;
    }

    try {
      await this.adminService.deleteProject(project.id);
    } catch {
      this.adminService.showToast('Error al eliminar el proyecto en Supabase.', 'error');
    }
  }

  getPhaseMeta(phase: ProjectPhase): { label: string; classes: string } {
    switch (phase) {
      case 'discovery':
        return { label: 'Descubrimiento', classes: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
      case 'design':
        return { label: 'Diseño UX/UI', classes: 'bg-purple-500/15 text-purple-300 border-purple-500/30' };
      case 'development':
        return { label: 'En Desarrollo', classes: 'bg-primary/15 text-primary border-primary/40' };
      case 'qa_testing':
        return { label: 'Pruebas & QA', classes: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' };
      case 'delivered':
        return { label: 'Entregado', classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' };
    }
  }

  getPriorityClasses(priority: ProjectPriority): string {
    switch (priority) {
      case 'critical':
        return 'text-error bg-error-container/40 border-error/40';
      case 'high':
        return 'text-tertiary bg-tertiary-container/40 border-tertiary/40';
      case 'medium':
        return 'text-primary bg-primary/10 border-primary/30';
      case 'low':
        return 'text-on-surface-variant bg-surface-container-high border-outline-variant/50';
    }
  }

  getInitials(name: string): string {
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map(n => n[0])
      .join('')
      .toUpperCase() || 'CL';
  }

  private getFutureDate(daysAhead: number): string {
    const date = new Date();
    date.setDate(date.getDate() + daysAhead);
    return date.toISOString().split('T')[0];
  }
}
