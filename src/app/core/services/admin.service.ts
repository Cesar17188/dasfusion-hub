import { Injectable, inject, signal, computed, OnDestroy } from '@angular/core';
import { RealtimeChannel } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';
import {
  Collaborator,
  CollaboratorInsert,
  CollaboratorUpdate,
  Lead,
  Profile,
  Project,
  ProjectInsert,
  ProjectTask,
  ProjectTaskInsert,
  ProjectTaskUpdate,
  ProjectUpdate,
  Quote
} from '../models/database.types';
import {
  AdminClientSummary,
  AdminKanbanColumn,
  AdminMetrics,
  AdminProjectView,
  AdminTaskView,
  CollaboratorRole,
  KanbanTaskStatus
} from '../models/admin.model';
import { ProjectPhase, ProjectPriority } from '../models/client-project.model';

@Injectable({
  providedIn: 'root'
})
export class AdminService implements OnDestroy {
  private supabaseService = inject(SupabaseService);

  // Estado base sincronizado con Supabase
  readonly profiles = signal<Profile[]>([]);
  readonly leads = signal<Lead[]>([]);
  readonly quotes = signal<Quote[]>([]);
  readonly rawProjects = signal<Project[]>([]);
  readonly collaborators = signal<Collaborator[]>([]);
  readonly allTasks = signal<ProjectTask[]>([]);

  // Estado de interfaz y alertas
  readonly isLoading = signal<boolean>(false);
  readonly isTasksLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly migrationNotice = signal<string | null>(null);
  readonly toastMessage = signal<{ type: 'success' | 'error'; text: string } | null>(null);

  private realtimeChannel: RealtimeChannel | null = null;
  private toastTimeoutId: ReturnType<typeof setTimeout> | null = null;

  readonly kanbanColumns: AdminKanbanColumn[] = [
    {
      id: 'backlog',
      title: 'Por Hacer',
      subtitle: 'Pendientes de inicio',
      badge: 'Backlog',
      accentClass: 'border-slate-500/40 bg-slate-500/10 text-slate-300',
      dotClass: 'bg-slate-400'
    },
    {
      id: 'in_progress',
      title: 'En Progreso',
      subtitle: 'Desarrollo activo',
      badge: 'Ejecución',
      accentClass: 'border-primary/40 bg-primary/10 text-primary',
      dotClass: 'bg-primary'
    },
    {
      id: 'review',
      title: 'En Revisión / QA',
      subtitle: 'Validación técnica',
      badge: 'QA',
      accentClass: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
      dotClass: 'bg-amber-400'
    },
    {
      id: 'done',
      title: 'Completado',
      subtitle: 'Entregables aprobados',
      badge: 'Listo',
      accentClass: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
      dotClass: 'bg-emerald-400'
    }
  ];

  // Mapa rápido de colaboradores por ID
  readonly collaboratorMap = computed(() => {
    const map = new Map<string, Collaborator>();
    for (const c of this.collaborators()) {
      map.set(c.id, c);
    }
    return map;
  });

  // Proyectos enriquecidos con información del cliente, colaborador líder y tareas Kanban
  readonly projects = computed<AdminProjectView[]>(() => {
    const profileMap = new Map<string, Profile>();
    for (const p of this.profiles()) {
      profileMap.set(p.id, p);
    }

    const leadMap = new Map<string, Lead>();
    for (const l of this.leads()) {
      leadMap.set(l.id, l);
    }

    const quoteByUser = new Map<string, Quote>();
    for (const q of this.quotes()) {
      if (q.user_id && !quoteByUser.has(q.user_id)) {
        quoteByUser.set(q.user_id, q);
      }
    }

    const collabMap = this.collaboratorMap();
    const tasksByProject = new Map<string, ProjectTask[]>();
    for (const task of this.allTasks()) {
      const list = tasksByProject.get(task.project_id) ?? [];
      list.push(task);
      tasksByProject.set(task.project_id, list);
    }

    return this.rawProjects().map(proj => {
      const profile = proj.user_id ? profileMap.get(proj.user_id) : undefined;
      const lead = proj.lead_id ? leadMap.get(proj.lead_id) : undefined;
      const quote = proj.user_id ? quoteByUser.get(proj.user_id) : undefined;
      const assignedCollab = proj.assigned_collaborator_id
        ? collabMap.get(proj.assigned_collaborator_id)
        : undefined;

      const projectTasks = tasksByProject.get(proj.id) ?? [];
      const tasksTotal = projectTasks.length;
      const tasksDone = projectTasks.filter(t => t.status === 'done').length;

      const phase = this.mapStatusToPhase(proj.status);
      const calculatedProgress =
        tasksTotal > 0
          ? Math.round((tasksDone / tasksTotal) * 100)
          : (proj.progress_percentage ?? this.getDefaultProgressForPhase(phase));

      const clientId = profile?.id ?? (lead ? `lead:${lead.id}` : 'unassigned');
      const clientName =
        profile?.full_name ||
        lead?.full_name ||
        quote?.client_name ||
        'Cliente sin asignar';
      const clientEmail =
        profile?.email ||
        lead?.email ||
        quote?.client_email ||
        'Sin correo registrado';
      const clientCompany =
        profile?.professional_title?.replace(/^Cliente\s*\/\s*/i, '') ||
        lead?.company ||
        'Cuenta Corporativa';

      return {
        id: proj.id,
        userId: proj.user_id,
        leadId: proj.lead_id,
        assignedCollaboratorId: proj.assigned_collaborator_id ?? null,
        assignedCollaboratorName: assignedCollab?.full_name ?? null,
        clientId,
        clientName,
        clientEmail,
        clientCompany,
        title: proj.title || 'Proyecto DASFusion',
        description: proj.description || '',
        phase,
        priority: this.normalizePriority(proj.priority),
        progressPercentage: Math.max(0, Math.min(100, calculatedProgress)),
        budget: Number(proj.budget ?? 0),
        techStack: Array.isArray(proj.tech_stack) ? proj.tech_stack : [],
        liveUrl: proj.live_url ?? null,
        startDate: proj.start_date || (proj.created_at ? proj.created_at.split('T')[0] : new Date().toISOString().split('T')[0]),
        targetDeliveryDate: proj.target_delivery_date || this.getFutureDate(30),
        createdAt: proj.created_at || new Date().toISOString(),
        tasksTotal,
        tasksDone
      };
    });
  });

  // Directorio unificado de clientes con métricas de sus proyectos contratados
  readonly clients = computed<AdminClientSummary[]>(() => {
    const projectList = this.projects();
    const quoteByUser = new Map<string, Quote>();
    for (const q of this.quotes()) {
      if (q.user_id && !quoteByUser.has(q.user_id)) {
        quoteByUser.set(q.user_id, q);
      }
    }

    const clientMap = new Map<string, AdminClientSummary>();

    // 1. Perfiles con rol cliente (o propietarios de proyectos)
    const projectOwnerIds = new Set(projectList.map(p => p.userId).filter(Boolean) as string[]);
    for (const profile of this.profiles()) {
      const isClientRole = !profile.role || profile.role === 'client';
      if (!isClientRole && !projectOwnerIds.has(profile.id)) continue;

      const ownedProjects = projectList.filter(p => p.userId === profile.id);
      const quote = quoteByUser.get(profile.id);
      const totalBudget = ownedProjects.reduce((sum, p) => sum + p.budget, 0);
      const avgProgress =
        ownedProjects.length > 0
          ? Math.round(ownedProjects.reduce((sum, p) => sum + p.progressPercentage, 0) / ownedProjects.length)
          : 0;

      clientMap.set(profile.id, {
        id: profile.id,
        fullName: profile.full_name || quote?.client_name || 'Cliente DASFusion',
        email: profile.email || quote?.client_email || 'Sin correo visible',
        companyOrTitle: profile.professional_title?.replace(/^Cliente\s*\/\s*/i, '') || 'Cliente Registrado',
        avatarUrl: profile.avatar_url,
        source: 'profile',
        projectCount: ownedProjects.length,
        totalBudget,
        averageProgress: avgProgress,
        createdAt: profile.created_at
      });
    }

    // 2. Leads vinculados a proyectos que no tienen cuenta de usuario
    for (const lead of this.leads()) {
      const key = `lead:${lead.id}`;
      const leadProjects = projectList.filter(p => p.leadId === lead.id && !p.userId);
      if (leadProjects.length === 0) continue;

      const totalBudget = leadProjects.reduce((sum, p) => sum + p.budget, 0);
      const avgProgress = Math.round(
        leadProjects.reduce((sum, p) => sum + p.progressPercentage, 0) / leadProjects.length
      );

      clientMap.set(key, {
        id: key,
        fullName: lead.full_name,
        email: lead.email,
        companyOrTitle: lead.company || 'Cliente por Lead',
        avatarUrl: null,
        source: 'lead',
        projectCount: leadProjects.length,
        totalBudget,
        averageProgress: avgProgress,
        createdAt: lead.created_at
      });
    }

    return Array.from(clientMap.values()).sort((a, b) => b.projectCount - a.projectCount);
  });

  // Métricas globales del panel de administración
  readonly metrics = computed<AdminMetrics>(() => {
    const projList = this.projects();
    const collabList = this.collaborators();
    const totalProjects = projList.length;
    const completedProjects = projList.filter(p => p.phase === 'delivered' || p.progressPercentage === 100).length;
    const activeProjects = totalProjects - completedProjects;
    const averageProgress =
      totalProjects > 0
        ? Math.round(projList.reduce((sum, p) => sum + p.progressPercentage, 0) / totalProjects)
        : 0;
    const totalContractedBudget = projList.reduce((sum, p) => sum + p.budget, 0);

    return {
      totalClients: this.clients().length,
      totalProjects,
      activeProjects,
      completedProjects,
      averageProgress,
      totalContractedBudget,
      totalCollaborators: collabList.length,
      projectAdminsCount: collabList.filter(c => c.role === 'project_admin').length,
      developersCount: collabList.filter(c => c.role === 'developer').length
    };
  });

  constructor() {
    if (typeof window !== 'undefined') {
      this.setupRealtimeSubscriptions();
    }
  }

  ngOnDestroy(): void {
    if (this.realtimeChannel) {
      this.supabaseService.client.removeChannel(this.realtimeChannel);
      this.realtimeChannel = null;
    }
    if (this.toastTimeoutId) {
      clearTimeout(this.toastTimeoutId);
    }
  }

  showToast(text: string, type: 'success' | 'error' = 'success') {
    this.toastMessage.set({ type, text });
    if (this.toastTimeoutId) {
      clearTimeout(this.toastTimeoutId);
    }
    this.toastTimeoutId = setTimeout(() => {
      this.toastMessage.set(null);
    }, 4000);
  }

  private setupRealtimeSubscriptions() {
    try {
      this.realtimeChannel = this.supabaseService.client
        .channel('admin-hub-realtime')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, () => {
          this.refreshProjects();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'project_tasks' }, () => {
          this.refreshTasks();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'collaborators' }, () => {
          this.refreshCollaborators();
        })
        .subscribe();
    } catch (err) {
      console.warn('No se pudo activar la suscripción en tiempo real del panel admin:', err);
    }
  }

  /**
   * Carga todos los datos del panel de administración desde Supabase
   */
  async loadAllData(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.migrationNotice.set(null);

    const missingTables: string[] = [];

    const [profilesRes, projectsRes, leadsRes, quotesRes, collaboratorsRes, tasksRes] =
      await Promise.allSettled([
        this.supabaseService.getAllProfiles(),
        this.supabaseService.getProjects(),
        this.supabaseService.getAllLeads(),
        this.supabaseService.getQuotes(),
        this.supabaseService.getCollaborators(),
        this.supabaseService.getProjectTasks()
      ]);

    if (profilesRes.status === 'fulfilled') {
      this.profiles.set(profilesRes.value);
    }
    if (projectsRes.status === 'fulfilled') {
      this.rawProjects.set(projectsRes.value);
    } else {
      this.errorMessage.set('No se pudieron cargar los proyectos desde Supabase. Verifica tus permisos de administrador.');
    }
    if (leadsRes.status === 'fulfilled') {
      this.leads.set(leadsRes.value);
    }
    if (quotesRes.status === 'fulfilled') {
      this.quotes.set(quotesRes.value);
    }

    if (collaboratorsRes.status === 'fulfilled') {
      this.collaborators.set(collaboratorsRes.value);
    } else if (this.isMissingTableError(collaboratorsRes.reason)) {
      missingTables.push('collaborators');
    }

    if (tasksRes.status === 'fulfilled') {
      this.allTasks.set(tasksRes.value);
    } else if (this.isMissingTableError(tasksRes.reason)) {
      missingTables.push('project_tasks');
    }

    if (missingTables.length > 0) {
      this.migrationNotice.set(
        `Faltan las tablas (${missingTables.join(', ')}) en Supabase. Ejecuta el archivo supabase/migrations/20261125_create_admin_module.sql en el SQL Editor de tu proyecto Supabase para habilitar todas las funciones.`
      );
    }

    this.isLoading.set(false);
  }

  async refreshProjects(): Promise<void> {
    try {
      const data = await this.supabaseService.getProjects();
      this.rawProjects.set(data);
    } catch (err) {
      console.error('Error actualizando proyectos:', err);
    }
  }

  async refreshTasks(): Promise<void> {
    try {
      const data = await this.supabaseService.getProjectTasks();
      this.allTasks.set(data);
    } catch (err) {
      if (!this.isMissingTableError(err)) {
        console.error('Error actualizando tareas Kanban:', err);
      }
    }
  }

  async refreshCollaborators(): Promise<void> {
    try {
      const data = await this.supabaseService.getCollaborators();
      this.collaborators.set(data);
    } catch (err) {
      if (!this.isMissingTableError(err)) {
        console.error('Error actualizando colaboradores:', err);
      }
    }
  }

  /* ==========================================================================
     Proyectos (CRUD Admin)
     ========================================================================== */

  async createProject(payload: ProjectInsert): Promise<Project> {
    const created = await this.supabaseService.createProject(payload);
    this.rawProjects.update(list => [created, ...list]);
    this.showToast(`Proyecto "${created.title}" creado correctamente.`);
    return created;
  }

  async updateProject(projectId: string, updates: ProjectUpdate): Promise<Project> {
    const updated = await this.supabaseService.updateProject(projectId, updates);
    this.rawProjects.update(list => list.map(p => (p.id === projectId ? updated : p)));
    return updated;
  }

  async updateProjectPhase(projectId: string, phase: ProjectPhase): Promise<void> {
    const currentTasks = this.allTasks().filter(t => t.project_id === projectId);
    const updates: ProjectUpdate = { status: phase };
    if (currentTasks.length === 0) {
      updates.progress_percentage = this.getDefaultProgressForPhase(phase);
    }
    await this.updateProject(projectId, updates);
    this.showToast('Fase del proyecto actualizada en Supabase.');
  }

  async deleteProject(projectId: string): Promise<void> {
    await this.supabaseService.deleteProject(projectId);
    this.rawProjects.update(list => list.filter(p => p.id !== projectId));
    this.allTasks.update(list => list.filter(t => t.project_id !== projectId));
    this.showToast('Proyecto eliminado correctamente.');
  }

  /* ==========================================================================
     Tablero Kanban por Proyecto (project_tasks)
     ========================================================================== */

  getTasksForProject(projectId: string): AdminTaskView[] {
    const collabMap = this.collaboratorMap();
    return this.allTasks()
      .filter(t => t.project_id === projectId)
      .sort((a, b) => a.position - b.position)
      .map(t => ({
        id: t.id,
        projectId: t.project_id,
        title: t.title,
        description: t.description ?? '',
        status: t.status,
        priority: this.normalizePriority(t.priority),
        assignedCollaboratorId: t.assigned_collaborator_id,
        assignedCollaboratorName: t.assigned_collaborator_id
          ? (collabMap.get(t.assigned_collaborator_id)?.full_name ?? null)
          : null,
        position: t.position,
        dueDate: t.due_date,
        createdAt: t.created_at ?? new Date().toISOString()
      }));
  }

  async createTask(payload: ProjectTaskInsert): Promise<ProjectTask> {
    const created = await this.supabaseService.createProjectTask(payload);
    this.allTasks.update(list => [...list, created]);
    await this.syncProjectProgressFromTasks(created.project_id);
    this.showToast('Tarea agregada al tablero Kanban.');
    return created;
  }

  async updateTask(taskId: string, updates: ProjectTaskUpdate): Promise<ProjectTask> {
    const updated = await this.supabaseService.updateProjectTask(taskId, updates);
    this.allTasks.update(list => list.map(t => (t.id === taskId ? updated : t)));
    await this.syncProjectProgressFromTasks(updated.project_id);
    return updated;
  }

  async moveTaskStatus(taskId: string, newStatus: KanbanTaskStatus): Promise<void> {
    const existing = this.allTasks().find(t => t.id === taskId);
    if (!existing || existing.status === newStatus) return;

    // Actualización optimista inmediata para fluidez en drag & drop
    this.allTasks.update(list =>
      list.map(t => (t.id === taskId ? { ...t, status: newStatus } : t))
    );

    try {
      await this.supabaseService.updateProjectTask(taskId, { status: newStatus });
      await this.syncProjectProgressFromTasks(existing.project_id);
    } catch (err) {
      // Revertir en caso de error
      this.allTasks.update(list =>
        list.map(t => (t.id === taskId ? existing : t))
      );
      this.showToast('No se pudo mover la tarea en Supabase.', 'error');
      throw err;
    }
  }

  async deleteTask(taskId: string): Promise<void> {
    const existing = this.allTasks().find(t => t.id === taskId);
    await this.supabaseService.deleteProjectTask(taskId);
    this.allTasks.update(list => list.filter(t => t.id !== taskId));
    if (existing) {
      await this.syncProjectProgressFromTasks(existing.project_id);
    }
    this.showToast('Tarea eliminada del tablero.');
  }

  /**
   * Genera un conjunto inicial de hitos Kanban profesionales para un proyecto vacío
   */
  async seedDefaultKanbanTasks(projectId: string, defaultCollaboratorId?: string | null): Promise<void> {
    this.isTasksLoading.set(true);
    try {
      const defaults: ProjectTaskInsert[] = [
        {
          project_id: projectId,
          title: 'Levantamiento de requerimientos y arquitectura',
          description: 'Definición de alcance técnico, historias de usuario y esquema de base de datos.',
          status: 'done',
          priority: 'high',
          assigned_collaborator_id: defaultCollaboratorId ?? null,
          position: 1
        },
        {
          project_id: projectId,
          title: 'Diseño de interfaz UX/UI y prototipos',
          description: 'Wireframes mobile-first, sistema de diseño y validación con cliente.',
          status: 'review',
          priority: 'high',
          assigned_collaborator_id: defaultCollaboratorId ?? null,
          position: 2
        },
        {
          project_id: projectId,
          title: 'Desarrollo de Backend, APIs y Supabase RLS',
          description: 'Implementación de endpoints, políticas de seguridad y lógica de negocio.',
          status: 'in_progress',
          priority: 'critical',
          assigned_collaborator_id: defaultCollaboratorId ?? null,
          position: 3
        },
        {
          project_id: projectId,
          title: 'Integración Frontend y componentes interactivos',
          description: 'Conexión reactiva con Signals, formularios y vistas responsivas.',
          status: 'in_progress',
          priority: 'high',
          assigned_collaborator_id: defaultCollaboratorId ?? null,
          position: 4
        },
        {
          project_id: projectId,
          title: 'Pruebas de calidad QA y seguridad',
          description: 'Validación funcional, pruebas de carga y revisión de accesibilidad.',
          status: 'backlog',
          priority: 'medium',
          assigned_collaborator_id: defaultCollaboratorId ?? null,
          position: 5
        },
        {
          project_id: projectId,
          title: 'Despliegue a producción y capacitación',
          description: 'Configuración de dominio, monitoreo y entrega oficial al cliente.',
          status: 'backlog',
          priority: 'high',
          assigned_collaborator_id: defaultCollaboratorId ?? null,
          position: 6
        }
      ];

      const inserted = await this.supabaseService.createProjectTasksBulk(defaults);
      this.allTasks.update(list => [...list, ...inserted]);
      await this.syncProjectProgressFromTasks(projectId);
      this.showToast('Plantilla de hitos Kanban creada en Supabase.');
    } finally {
      this.isTasksLoading.set(false);
    }
  }

  private async syncProjectProgressFromTasks(projectId: string): Promise<void> {
    const projectTasks = this.allTasks().filter(t => t.project_id === projectId);
    if (projectTasks.length === 0) return;

    const doneCount = projectTasks.filter(t => t.status === 'done').length;
    const progress = Math.round((doneCount / projectTasks.length) * 100);

    // Determinar fase sugerida según el progreso si aplica
    const updates: ProjectUpdate = { progress_percentage: progress };
    if (progress === 100) {
      updates.status = 'delivered';
    }

    try {
      const updated = await this.supabaseService.updateProject(projectId, updates);
      this.rawProjects.update(list => list.map(p => (p.id === projectId ? updated : p)));
    } catch (err) {
      console.warn('No se pudo sincronizar progress_percentage del proyecto:', err);
    }
  }

  /* ==========================================================================
     Control de Colaboradores (collaborators)
     ========================================================================== */

  async createCollaborator(payload: CollaboratorInsert): Promise<Collaborator> {
    const created = await this.supabaseService.createCollaborator(payload);
    this.collaborators.update(list => [created, ...list]);
    this.showToast(`Colaborador "${created.full_name}" registrado en Supabase.`);
    return created;
  }

  async updateCollaborator(id: string, updates: CollaboratorUpdate): Promise<Collaborator> {
    const updated = await this.supabaseService.updateCollaborator(id, updates);
    this.collaborators.update(list => list.map(c => (c.id === id ? updated : c)));
    this.showToast(`Datos de "${updated.full_name}" actualizados en Supabase.`);
    return updated;
  }

  async changeCollaboratorRole(collaborator: Collaborator, newRole: CollaboratorRole): Promise<Collaborator> {
    if (collaborator.role === newRole) return collaborator;

    const updated = await this.supabaseService.updateCollaborator(collaborator.id, { role: newRole });
    this.collaborators.update(list => list.map(c => (c.id === collaborator.id ? updated : c)));

    const roleLabel = newRole === 'project_admin' ? 'Administrador de Proyectos' : 'Desarrollador';
    this.showToast(`Rol de ${updated.full_name} actualizado a ${roleLabel}.`);
    return updated;
  }

  async deleteCollaborator(id: string): Promise<void> {
    await this.supabaseService.deleteCollaborator(id);
    this.collaborators.update(list => list.filter(c => c.id !== id));
    this.showToast('Colaborador eliminado de la base de datos.');
  }

  /* ==========================================================================
     Utilidades
     ========================================================================== */

  private isMissingTableError(err: unknown): boolean {
    const e = err as { code?: string; message?: string } | null;
    if (!e) return false;
    return (
      e.code === '42P01' ||
      e.code === 'PGRST205' ||
      Boolean(e.message?.includes('Could not find the table')) ||
      Boolean(e.message?.includes('does not exist'))
    );
  }

  private mapStatusToPhase(status?: string | null): ProjectPhase {
    if (!status) return 'discovery';
    const s = status.toLowerCase();
    if (s === 'discovery' || s === 'lead' || s === 'architecture') return 'discovery';
    if (s === 'design') return 'design';
    if (s === 'development') return 'development';
    if (s === 'qa_testing' || s === 'testing') return 'qa_testing';
    if (s === 'delivered' || s === 'completed' || s === 'delivery') return 'delivered';
    return 'development';
  }

  private getDefaultProgressForPhase(phase: ProjectPhase): number {
    switch (phase) {
      case 'discovery': return 15;
      case 'design': return 35;
      case 'development': return 65;
      case 'qa_testing': return 85;
      case 'delivered': return 100;
    }
  }

  private normalizePriority(priority?: string | null): ProjectPriority {
    if (priority === 'low' || priority === 'medium' || priority === 'high' || priority === 'critical') {
      return priority;
    }
    return 'medium';
  }

  private getFutureDate(daysAhead: number): string {
    const date = new Date();
    date.setDate(date.getDate() + daysAhead);
    return date.toISOString().split('T')[0];
  }
}
