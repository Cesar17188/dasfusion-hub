import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdminService } from '../../../core/services/admin.service';
import { AdminProjectView, AdminTaskView, KanbanTaskStatus } from '../../../core/models/admin.model';
import { ProjectPhase, ProjectPriority } from '../../../core/models/client-project.model';

@Component({
  selector: 'app-admin-project-kanban',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-project-kanban.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminProjectKanbanComponent implements OnInit {
  readonly adminService = inject(AdminService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  readonly selectedProjectId = signal<string | null>(null);
  readonly draggedTaskId = signal<string | null>(null);
  readonly dragOverColumn = signal<KanbanTaskStatus | null>(null);

  // Modal de Tarea Kanban
  readonly isTaskModalOpen = signal(false);
  readonly editingTaskId = signal<string | null>(null);
  readonly isSavingTask = signal(false);
  readonly taskFormError = signal<string | null>(null);

  readonly statusOrder: KanbanTaskStatus[] = ['backlog', 'in_progress', 'review', 'done'];

  readonly taskForm: FormGroup = this.fb.group({
    title: ['', [Validators.required, Validators.minLength(2)]],
    description: [''],
    status: ['backlog', Validators.required],
    priority: ['medium', Validators.required],
    assigned_collaborator_id: [''],
    due_date: ['']
  });

  // Proyecto activo seleccionado
  readonly selectedProject = computed<AdminProjectView | null>(() => {
    const id = this.selectedProjectId();
    const list = this.adminService.projects();
    if (list.length === 0) return null;
    if (id) {
      return list.find(p => p.id === id) ?? list[0];
    }
    return list[0];
  });

  // Tareas del proyecto activo
  readonly projectTasks = computed<AdminTaskView[]>(() => {
    const proj = this.selectedProject();
    if (!proj) return [];
    return this.adminService.getTasksForProject(proj.id);
  });

  // Resumen de conteo por estado
  readonly taskStats = computed(() => {
    const tasks = this.projectTasks();
    return {
      total: tasks.length,
      backlog: tasks.filter(t => t.status === 'backlog').length,
      in_progress: tasks.filter(t => t.status === 'in_progress').length,
      review: tasks.filter(t => t.status === 'review').length,
      done: tasks.filter(t => t.status === 'done').length
    };
  });

  constructor() {
    // Auto-seleccionar el primer proyecto cuando carguen datos en /admin/kanban sin parámetro
    effect(() => {
      const currentId = this.selectedProjectId();
      const projects = this.adminService.projects();
      if (!currentId && projects.length > 0) {
        this.selectedProjectId.set(projects[0].id);
      }
    });
  }

  ngOnInit(): void {
    this.route.paramMap.subscribe(params => {
      const id = params.get('id');
      if (id) {
        this.selectedProjectId.set(id);
      }
    });
  }

  onProjectSwitch(projectId: string): void {
    this.selectedProjectId.set(projectId);
    this.router.navigate(['/admin/projects', projectId, 'kanban'], { replaceUrl: true });
  }

  getTasksByStatus(status: KanbanTaskStatus): AdminTaskView[] {
    return this.projectTasks().filter(t => t.status === status);
  }

  canMovePrev(status: KanbanTaskStatus): boolean {
    return this.statusOrder.indexOf(status) > 0;
  }

  canMoveNext(status: KanbanTaskStatus): boolean {
    return this.statusOrder.indexOf(status) < this.statusOrder.length - 1;
  }

  async moveTaskStep(task: AdminTaskView, direction: 'prev' | 'next'): Promise<void> {
    const idx = this.statusOrder.indexOf(task.status);
    const nextIdx = direction === 'next' ? idx + 1 : idx - 1;
    if (nextIdx >= 0 && nextIdx < this.statusOrder.length) {
      await this.adminService.moveTaskStatus(task.id, this.statusOrder[nextIdx]);
    }
  }

  // Drag & Drop nativo HTML5
  onDragStart(taskId: string, event: DragEvent): void {
    this.draggedTaskId.set(taskId);
    event.dataTransfer?.setData('text/plain', taskId);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
    }
  }

  onDragEnd(): void {
    this.draggedTaskId.set(null);
    this.dragOverColumn.set(null);
  }

  onDragOver(columnId: KanbanTaskStatus, event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    if (this.dragOverColumn() !== columnId) {
      this.dragOverColumn.set(columnId);
    }
  }

  onDragLeave(columnId: KanbanTaskStatus): void {
    if (this.dragOverColumn() === columnId) {
      this.dragOverColumn.set(null);
    }
  }

  async onDrop(columnId: KanbanTaskStatus, event: DragEvent): Promise<void> {
    event.preventDefault();
    const taskId = this.draggedTaskId() || event.dataTransfer?.getData('text/plain') || null;
    this.draggedTaskId.set(null);
    this.dragOverColumn.set(null);

    if (taskId) {
      await this.adminService.moveTaskStatus(taskId, columnId);
    }
  }

  async onPhaseChange(newPhase: string): Promise<void> {
    const proj = this.selectedProject();
    if (!proj) return;
    await this.adminService.updateProjectPhase(proj.id, newPhase as ProjectPhase);
  }

  async onLeadCollaboratorChange(collaboratorId: string): Promise<void> {
    const proj = this.selectedProject();
    if (!proj) return;
    await this.adminService.updateProject(proj.id, {
      assigned_collaborator_id: collaboratorId || null
    });
    this.adminService.showToast('Responsable del proyecto actualizado.');
  }

  async seedDefaultTasks(): Promise<void> {
    const proj = this.selectedProject();
    if (!proj) return;
    try {
      await this.adminService.seedDefaultKanbanTasks(proj.id, proj.assignedCollaboratorId);
    } catch {
      this.adminService.showToast(
        'No se pudo crear la plantilla. Verifica que la tabla project_tasks esté migrada en Supabase.',
        'error'
      );
    }
  }

  openCreateTaskModal(initialStatus: KanbanTaskStatus = 'backlog'): void {
    const proj = this.selectedProject();
    if (!proj) return;

    this.editingTaskId.set(null);
    this.taskFormError.set(null);
    this.taskForm.reset({
      title: '',
      description: '',
      status: initialStatus,
      priority: 'medium',
      assigned_collaborator_id: proj.assignedCollaboratorId ?? '',
      due_date: ''
    });
    this.isTaskModalOpen.set(true);
  }

  openEditTaskModal(task: AdminTaskView): void {
    this.editingTaskId.set(task.id);
    this.taskFormError.set(null);
    this.taskForm.reset({
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      assigned_collaborator_id: task.assignedCollaboratorId ?? '',
      due_date: task.dueDate ?? ''
    });
    this.isTaskModalOpen.set(true);
  }

  closeTaskModal(): void {
    this.isTaskModalOpen.set(false);
    this.editingTaskId.set(null);
    this.taskFormError.set(null);
  }

  async saveTask(): Promise<void> {
    const proj = this.selectedProject();
    if (!proj || this.taskForm.invalid || this.isSavingTask()) return;

    this.isSavingTask.set(true);
    this.taskFormError.set(null);

    const raw = this.taskForm.value;
    const payload = {
      title: String(raw.title).trim(),
      description: String(raw.description || '').trim(),
      status: raw.status as KanbanTaskStatus,
      priority: raw.priority as ProjectPriority,
      assigned_collaborator_id: raw.assigned_collaborator_id || null,
      due_date: raw.due_date || null
    };

    try {
      const editId = this.editingTaskId();
      if (editId) {
        await this.adminService.updateTask(editId, payload);
        this.adminService.showToast('Tarea actualizada en Supabase.');
      } else {
        await this.adminService.createTask({
          ...payload,
          project_id: proj.id,
          position: this.projectTasks().length + 1
        });
      }
      this.closeTaskModal();
    } catch (err: unknown) {
      const e = err as { message?: string } | null;
      this.taskFormError.set(
        e?.message || 'Error al guardar la tarea. Verifica que la migración de project_tasks esté aplicada.'
      );
    } finally {
      this.isSavingTask.set(false);
    }
  }

  async deleteTask(task: AdminTaskView): Promise<void> {
    if (typeof window !== 'undefined' && !window.confirm(`¿Eliminar la tarea "${task.title}" del tablero?`)) {
      return;
    }

    try {
      await this.adminService.deleteTask(task.id);
    } catch {
      this.adminService.showToast('No se pudo eliminar la tarea.', 'error');
    }
  }

  getPriorityBadge(priority: ProjectPriority): { label: string; classes: string } {
    switch (priority) {
      case 'critical':
        return { label: 'Crítica', classes: 'bg-error-container/60 text-error border-error/40' };
      case 'high':
        return { label: 'Alta', classes: 'bg-tertiary-container/50 text-tertiary border-tertiary/40' };
      case 'medium':
        return { label: 'Media', classes: 'bg-primary/15 text-primary border-primary/30' };
      case 'low':
        return { label: 'Baja', classes: 'bg-surface-container-highest text-on-surface-variant border-outline-variant/50' };
    }
  }
}
