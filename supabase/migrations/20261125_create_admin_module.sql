-- ==============================================================================
-- Migration: Admin Module (Collaborators, Project Kanban Tasks & Admin RLS)
-- Target DB: Supabase (PostgreSQL)
-- ==============================================================================

-- 1. Expand allowed roles in public.profiles to include 'project_admin'
DO $$
DECLARE
    constraint_name TEXT;
BEGIN
    SELECT con.conname INTO constraint_name
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'profiles'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%role%';

    IF constraint_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', constraint_name);
    END IF;

    ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('admin', 'project_admin', 'developer', 'client'));
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Ensure email column exists on profiles for easier admin client lookup
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'email'
    ) THEN
        ALTER TABLE public.profiles ADD COLUMN email TEXT;
    END IF;
END $$;

-- Backfill existing profile emails from auth.users where available
UPDATE public.profiles p
SET email = u.email
FROM auth.users u
WHERE p.id = u.id
  AND (p.email IS NULL OR p.email = '');

-- 2. Create table 'collaborators' (Control de Colaboradores)
CREATE TABLE IF NOT EXISTS public.collaborators (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    professional_title TEXT DEFAULT 'Desarrollador Full Stack',
    specialty TEXT DEFAULT 'Fullstack Engineering',
    role TEXT NOT NULL DEFAULT 'developer' CHECK (role IN ('developer', 'project_admin')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'on_leave')),
    skills TEXT[] DEFAULT '{}',
    avatar_url TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_collaborators_email ON public.collaborators(lower(email));
CREATE INDEX IF NOT EXISTS idx_collaborators_role ON public.collaborators(role);
CREATE INDEX IF NOT EXISTS idx_collaborators_status ON public.collaborators(status);
CREATE INDEX IF NOT EXISTS idx_collaborators_profile_id ON public.collaborators(profile_id);

-- 3. Add optional assigned_collaborator_id to public.projects
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'projects' AND column_name = 'assigned_collaborator_id'
    ) THEN
        ALTER TABLE public.projects
        ADD COLUMN assigned_collaborator_id UUID REFERENCES public.collaborators(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_projects_assigned_collaborator ON public.projects(assigned_collaborator_id);

-- 4. Create table 'project_tasks' (Modelo Kanban de visualización por proyecto)
CREATE TABLE IF NOT EXISTS public.project_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'backlog' CHECK (status IN ('backlog', 'in_progress', 'review', 'done')),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    assigned_collaborator_id UUID REFERENCES public.collaborators(id) ON DELETE SET NULL,
    position INTEGER NOT NULL DEFAULT 0,
    due_date DATE,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_project_tasks_project_id ON public.project_tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_project_tasks_status ON public.project_tasks(status);
CREATE INDEX IF NOT EXISTS idx_project_tasks_collaborator ON public.project_tasks(assigned_collaborator_id);

-- 5. Helper function: Check if current authenticated user is an administrator
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND role IN ('admin', 'project_admin')
    ) OR EXISTS (
        SELECT 1 FROM public.collaborators
        WHERE (
            profile_id = auth.uid()
            OR lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
        )
        AND role = 'project_admin'
        AND status = 'active'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- 6. Trigger: Sync collaborator role changes with public.profiles when user exists
CREATE OR REPLACE FUNCTION public.sync_collaborator_to_profile()
RETURNS TRIGGER AS $$
DECLARE
    matched_user_id UUID;
BEGIN
    -- Locate auth user by email if profile_id is not linked yet
    IF NEW.profile_id IS NULL THEN
        SELECT id INTO matched_user_id
        FROM auth.users
        WHERE lower(email) = lower(NEW.email)
        LIMIT 1;

        IF matched_user_id IS NOT NULL THEN
            NEW.profile_id := matched_user_id;
        END IF;
    END IF;

    -- Sync role & name into public.profiles when linked
    IF NEW.profile_id IS NOT NULL THEN
        UPDATE public.profiles
        SET
            role = CASE
                WHEN NEW.status = 'active' THEN NEW.role
                ELSE 'developer'
            END,
            full_name = COALESCE(NULLIF(NEW.full_name, ''), full_name),
            professional_title = COALESCE(NULLIF(NEW.professional_title, ''), professional_title)
        WHERE id = NEW.profile_id
          AND role <> 'admin'; -- Preserve super-admin accounts
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_sync_collaborator_to_profile ON public.collaborators;
CREATE TRIGGER trg_sync_collaborator_to_profile
    BEFORE INSERT OR UPDATE ON public.collaborators
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_collaborator_to_profile();

-- 7. Trigger: Auto-update updated_at timestamps
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_collaborators_updated_at ON public.collaborators;
CREATE TRIGGER set_collaborators_updated_at
    BEFORE UPDATE ON public.collaborators
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_project_tasks_updated_at ON public.project_tasks;
CREATE TRIGGER set_project_tasks_updated_at
    BEFORE UPDATE ON public.project_tasks
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- 8. Trigger: Auto-recalculate projects.progress_percentage when project_tasks change
CREATE OR REPLACE FUNCTION public.recalculate_project_progress()
RETURNS TRIGGER AS $$
DECLARE
    target_project_id UUID;
    total_tasks INTEGER;
    done_tasks INTEGER;
    computed_progress INTEGER;
BEGIN
    target_project_id := COALESCE(NEW.project_id, OLD.project_id);

    SELECT
        COUNT(*),
        COUNT(*) FILTER (WHERE status = 'done')
    INTO total_tasks, done_tasks
    FROM public.project_tasks
    WHERE project_id = target_project_id;

    IF total_tasks > 0 THEN
        computed_progress := ROUND((done_tasks::NUMERIC / total_tasks::NUMERIC) * 100);
        UPDATE public.projects
        SET progress_percentage = computed_progress
        WHERE id = target_project_id;
    END IF;

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_recalculate_project_progress ON public.project_tasks;
CREATE TRIGGER trg_recalculate_project_progress
    AFTER INSERT OR UPDATE OR DELETE ON public.project_tasks
    FOR EACH ROW
    EXECUTE FUNCTION public.recalculate_project_progress();

-- 9. Update signup trigger to also store email and respect pre-registered collaborator role
CREATE OR REPLACE FUNCTION public.handle_new_user_registration()
RETURNS TRIGGER AS $$
DECLARE
    assigned_role TEXT;
    collab_role TEXT;
    user_name TEXT;
    company_name TEXT;
BEGIN
    -- Check if email belongs to an active pre-registered collaborator
    SELECT role INTO collab_role
    FROM public.collaborators
    WHERE lower(email) = lower(NEW.email)
      AND status = 'active'
    LIMIT 1;

    assigned_role := COALESCE(collab_role, NEW.raw_user_meta_data->>'role', 'client');

    user_name := COALESCE(
        NEW.raw_user_meta_data->>'full_name',
        NEW.raw_user_meta_data->>'name',
        SPLIT_PART(NEW.email, '@', 1)
    );

    company_name := COALESCE(NEW.raw_user_meta_data->>'company', '');

    INSERT INTO public.profiles (
        id,
        email,
        full_name,
        professional_title,
        bio,
        avatar_url,
        role,
        created_at
    )
    VALUES (
        NEW.id,
        NEW.email,
        user_name,
        CASE
            WHEN company_name <> '' THEN 'Cliente / ' || company_name
            ELSE 'Cliente DASFusion'
        END,
        'Usuario registrado en la plataforma',
        NEW.raw_user_meta_data->>'avatar_url',
        assigned_role,
        timezone('utc'::text, now())
    )
    ON CONFLICT (id) DO UPDATE SET
        email = COALESCE(EXCLUDED.email, public.profiles.email),
        role = COALESCE(collab_role, public.profiles.role, EXCLUDED.role),
        full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name);

    -- Link collaborator profile_id if matched
    UPDATE public.collaborators
    SET profile_id = NEW.id
    WHERE lower(email) = lower(NEW.email)
      AND profile_id IS NULL;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 10. Enable Row Level Security (RLS) & Policies

-- 10a. Collaborators RLS
ALTER TABLE public.collaborators ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage collaborators" ON public.collaborators;
CREATE POLICY "Admins can manage collaborators"
    ON public.collaborators
    FOR ALL
    USING (public.is_admin_user())
    WITH CHECK (public.is_admin_user());

DROP POLICY IF EXISTS "Collaborators can read own record" ON public.collaborators;
CREATE POLICY "Collaborators can read own record"
    ON public.collaborators
    FOR SELECT
    USING (
        profile_id = auth.uid()
        OR lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    );

-- 10b. Project Tasks RLS
ALTER TABLE public.project_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage all project tasks" ON public.project_tasks;
CREATE POLICY "Admins can manage all project tasks"
    ON public.project_tasks
    FOR ALL
    USING (public.is_admin_user())
    WITH CHECK (public.is_admin_user());

DROP POLICY IF EXISTS "Clients can view tasks of their own projects" ON public.project_tasks;
CREATE POLICY "Clients can view tasks of their own projects"
    ON public.project_tasks
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.projects p
            WHERE p.id = project_tasks.project_id
              AND p.user_id = auth.uid()
        )
    );

-- 10c. Admin full-access policies on existing tables (projects, profiles, quotes, leads)
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins can manage all projects" ON public.projects;
CREATE POLICY "Admins can manage all projects"
    ON public.projects
    FOR ALL
    USING (public.is_admin_user())
    WITH CHECK (public.is_admin_user());

DROP POLICY IF EXISTS "Admins can update any profile" ON public.profiles;
CREATE POLICY "Admins can update any profile"
    ON public.profiles
    FOR UPDATE
    USING (public.is_admin_user());

DROP POLICY IF EXISTS "Admins can view all quotes" ON public.quotes;
CREATE POLICY "Admins can view all quotes"
    ON public.quotes
    FOR SELECT
    USING (public.is_admin_user());

DROP POLICY IF EXISTS "Admins can update all quotes" ON public.quotes;
CREATE POLICY "Admins can update all quotes"
    ON public.quotes
    FOR UPDATE
    USING (public.is_admin_user());

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins can view all leads" ON public.leads;
CREATE POLICY "Admins can view all leads"
    ON public.leads
    FOR SELECT
    USING (public.is_admin_user());

DROP POLICY IF EXISTS "Admins can update all leads" ON public.leads;
CREATE POLICY "Admins can update all leads"
    ON public.leads
    FOR UPDATE
    USING (public.is_admin_user());

-- 11. Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.collaborators TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_tasks TO authenticated;

-- ==============================================================================
-- NOTA PARA HABILITAR EL PRIMER ADMINISTRADOR EN SUPABASE SQL EDITOR:
-- Ejecuta la siguiente consulta reemplazando el correo por tu cuenta de admin:
--
-- UPDATE public.profiles
-- SET role = 'admin'
-- WHERE id = (SELECT id FROM auth.users WHERE email = 'tu-correo@dasfusion.ec');
-- ==============================================================================
