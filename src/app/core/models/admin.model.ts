import { ProjectPhase, ProjectPriority } from './client-project.model';

export type CollaboratorRole = 'developer' | 'project_admin';
export type CollaboratorStatus = 'active' | 'inactive' | 'on_leave';
export type KanbanTaskStatus = 'backlog' | 'in_progress' | 'review' | 'done';

export interface AdminClientSummary {
  id: string;
  fullName: string;
  email: string;
  companyOrTitle: string;
  avatarUrl: string | null;
  source: 'profile' | 'lead' | 'quote';
  projectCount: number;
  totalBudget: number;
  averageProgress: number;
  createdAt: string | null;
}

export interface AdminProjectView {
  id: string;
  userId: string | null;
  leadId: string | null;
  assignedCollaboratorId: string | null;
  assignedCollaboratorName: string | null;
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientCompany: string;
  title: string;
  description: string;
  phase: ProjectPhase;
  priority: ProjectPriority;
  progressPercentage: number;
  budget: number;
  techStack: string[];
  liveUrl: string | null;
  startDate: string;
  targetDeliveryDate: string;
  createdAt: string;
  tasksTotal: number;
  tasksDone: number;
}

export interface AdminTaskView {
  id: string;
  projectId: string;
  title: string;
  description: string;
  status: KanbanTaskStatus;
  priority: ProjectPriority;
  assignedCollaboratorId: string | null;
  assignedCollaboratorName: string | null;
  position: number;
  dueDate: string | null;
  createdAt: string;
}

export interface AdminKanbanColumn {
  id: KanbanTaskStatus;
  title: string;
  subtitle: string;
  badge: string;
  accentClass: string;
  dotClass: string;
}

export interface AdminMetrics {
  totalClients: number;
  totalProjects: number;
  activeProjects: number;
  completedProjects: number;
  averageProgress: number;
  totalContractedBudget: number;
  totalCollaborators: number;
  projectAdminsCount: number;
  developersCount: number;
}
