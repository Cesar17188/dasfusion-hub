# 🚀 DASFusion Hub — Enterprise Client Portal, Admin Console & Engineering Showcase

![Angular](https://img.shields.io/badge/Angular-21.x-DD0031?style=flat&logo=angular)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat&logo=typescript)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v4-06B6D4?style=flat&logo=tailwindcss)
![Supabase](https://img.shields.io/badge/Supabase-Database%20%26%20Auth-3ECF8E?style=flat&logo=supabase)
![Status](https://img.shields.io/badge/Status-Production%20Ready-brightgreen)

Plataforma integral, portal de clientes y consola administrativa para **DASFusion Technologies**. Combina una landing page corporativa orientada a la conversión (con acceso integrado a **DASFusion Store** y optimización SEO/AEO), un portal privado de clientes en tiempo real y un módulo administrativo completo para control de clientes, proyectos en tablero Kanban y gestión de colaboradores conectado a Supabase.

---

## 🌟 Características Principales

### 🌐 1. Landing Page Pública (Mobile-First, SEO & AEO)
- **Navegación Fluida & Responsiva:** Navbar fija con desenfoque de fondo (*backdrop blur*), menú móvil interactivo y desplazamiento suave (*smooth scroll*) anclado a secciones clave (`#inicio`, `#cotizador`, `#oficina`, `#proyectos`, `#equipo`).
- **Hero Interactivo + Panel Oficial DASFusion Store:**
  - Presentación visual en modo oscuro, métricas SLA y llamados a la acción duales (*Iniciar Cotización* y *Explorar Proyectos*).
  - **Panel de redirección a [DASFusion Store](https://www.store.dasfusion.ec)** (tienda oficial de tecnología, telefonía móvil y equipos audiovisuales) con ubicación adaptativa sin duplicación de contenido: debajo del botón *Explorar Proyectos* en móvil y en la parte inferior del Hero en escritorio.
  - Redacción optimizada con tripletas semánticas naturales, microdatos `Schema.org/Store`, JSON-LD en `src/index.html` y mapas de sitio en `public/sites.xml`, `public/sitemap.xml` y `public/robots.txt`.
- **Showcase de Casos de Éxito & Portafolio:** Filtros por categoría (AI & ML, Fullstack Web, SaaS Enterprise, Cloud & DevOps, Mobile Apps) e inspección detallada de arquitecturas y métricas alcanzadas.
- **Tech Stack Marquee:** Carrusel continuo con tecnologías dominadas (Angular, Python, Node.js, Supabase, Google Cloud, Docker, Kubernetes, TailwindCSS, etc.).
- **Perfiles del Equipo de Ingeniería:** Fichas profesionales de los arquitectos e ingenieros líderes con enlaces directos y especialidades.
- **Footer Corporativo:** Enlaces de navegación, redes sociales, correo oficial (`proyectos@dasfusion.ec`) y botón de contacto directo a **WhatsApp (+593 98 714 8786)**.

### 💼 2. Portal Privado de Clientes (`/portal`)
- **Dashboard en Tiempo Real:** Métricas automáticas consolidadas (proyectos activos, entregables completados, avance porcentual ponderado y salud del proyecto) calculadas con Angular Signals.
- **Tablero Kanban Interactivo:** Gestión de ciclo de vida del proyecto por fases (*Discovery*, *Design*, *Development*, *QA Testing*, *Delivered*) con persistencia en Supabase y sincronización en tiempo real vía WebSockets.
- **Lista y Ficha de Proyectos:** Visualización de requerimientos modulares (*Must have / Nice to have*), progreso interactivo y especificaciones técnicas.
- **Cotizador & Motor de Estimación:**
  - Selección de categoría (*AI & ML*, *Web*, *SaaS*, *Mobile*, *Cloud*, *Automatización*).
  - Guardado simultáneo en tablas `quotes` y `projects` de Supabase.
  - Notificaciones automáticas por correo electrónico (`proyectos@dasfusion.ec`) y apertura de chat estructurado en WhatsApp.
- **Configuración de Cuenta & Perfil:** Actualización de datos personales, preferencias de correo y credenciales.

### 🛡️ 3. Módulo de Administración (`/admin`)
- **Acceso Directo y Login Administrativo (`/admin` → `/admin/login`):**
  - Autenticación por correo/contraseña, restablecimiento de contraseña y acceso con Google OAuth.
  - Verificación estricta de privilegios (`admin` o `project_admin`) mediante `adminGuard` y `adminGuestGuard` consultando `profiles` y `collaborators` en Supabase.
- **Dashboard de Clientes y Control de Proyectos (`/admin/dashboard`):**
  - KPIs globales (clientes totales, proyectos contratados, avance promedio, cartera y equipo).
  - Directorio interactivo de clientes que filtra sus proyectos contratados al seleccionarlos.
  - CRUD completo de proyectos con asignación de cliente, colaborador responsable, fase, prioridad, presupuesto y barra de porcentaje de avance.
- **Tablero Kanban por Proyecto (`/admin/kanban` y `/admin/projects/:id/kanban`):**
  - Al seleccionar un proyecto se visualiza su avance en un modelo Kanban de 4 columnas (*Por Hacer*, *En Progreso*, *En Revisión / QA*, *Completado*).
  - Soporta Drag & Drop en escritorio, controles de movimiento rápido en móvil, asignación de colaboradores por tarjeta, plantilla inicial de 6 hitos DASFusion y recálculo automático del porcentaje de avance (`projects.progress_percentage`) en Supabase.
- **Control de Colaboradores (`/admin/collaborators`):**
  - Registro, edición, búsqueda, filtrado y eliminación de colaboradores en Supabase (`public.collaborators`).
  - Selector directo para cambiar el rol de **Desarrollador (`developer`)** a **Administrador de Proyectos (`project_admin`)** y viceversa, sincronizado automáticamente con `public.profiles` mediante trigger en PostgreSQL.

### 🔐 4. Autenticación & Seguridad
- Autenticación con **Supabase Auth** (Correo/Contraseña y Google OAuth).
- Protección de rutas mediante `authGuard` (`/portal`), `adminGuard` (`/admin`) y `adminGuestGuard` (`/admin/login`).
- Políticas **Row Level Security (RLS)** obligatorias en PostgreSQL, incluyendo la función `public.is_admin_user()` para acceso administrativo seguro.

---

## 🛠️ Stack Tecnológico

| Capa | Tecnología |
| :--- | :--- |
| **Framework Frontend** | [Angular 21](https://angular.dev/) (Standalone Components, Signals, `OnPush`, Native Control Flow `@if`/`@for`) |
| **Renderizado** | Angular SSR híbrido (`RenderMode.Prerender` en rutas públicas, `RenderMode.Client` en `/admin/**`) |
| **Estilos & Diseño** | [TailwindCSS v4](https://tailwindcss.com/) + Tokens de Diseño CSS nativos (`@layer components`) |
| **Backend & Base de Datos** | [Supabase](https://supabase.com/) (PostgreSQL, Auth, Realtime, Storage, Edge Functions, RLS) |
| **Tipado & Lenguaje** | TypeScript 5.x con validación estricta |
| **Formularios** | Angular Reactive Forms con validaciones tipadas |

---

## 📂 Estructura del Proyecto

```text
dasfusion-hub/
├── public/                     # Recursos estáticos públicos (favicon.ico, sites.xml, sitemap.xml, robots.txt)
├── supabase/
│   ├── functions/              # Edge Functions en Deno (send-quote-email)
│   └── migrations/             # Scripts SQL de esquema, triggers y políticas RLS
│       ├── 20260929_create_quotes_table.sql
│       ├── 20261001_ensure_client_role_on_signup.sql
│       └── 20261125_create_admin_module.sql
├── src/
│   ├── app/
│   │   ├── admin/              # Módulo Administrativo (/admin)
│   │   │   ├── layout/         # Shell responsivo con barra superior, alertas y sincronización
│   │   │   └── pages/          # Login Admin, Dashboard Clientes/Proyectos, Kanban por Proyecto, Colaboradores
│   │   ├── core/               # Núcleo: Servicios globales, guards y modelos
│   │   │   ├── guards/         # auth.guard.ts, admin.guard.ts
│   │   │   ├── models/         # database.types.ts, client-project.model.ts, admin.model.ts
│   │   │   └── services/       # AuthService, SupabaseService, AdminService, ClientProjectService, QuoteService
│   │   ├── features/           # Vistas públicas y autenticación de clientes
│   │   │   ├── auth/           # Login, Registro (Signup), Callback OAuth
│   │   │   └── landing/        # Hero (+ Panel DASFusion Store), Marquee, Showcase, Team, Estimator, Office
│   │   ├── portal/             # Portal de Clientes (/portal)
│   │   │   ├── components/     # Modales y componentes del portal
│   │   │   ├── layout/         # Layout envolvente del portal
│   │   │   └── pages/          # Dashboard, Proyectos, Kanban, Estimador, Configuración
│   │   ├── shared/             # Componentes reutilizables (Navbar, Footer, Pipes)
│   │   ├── app.config.ts       # Configuración global de Angular y proveedores
│   │   ├── app.routes.ts       # Definición de rutas públicas, /portal y /admin (lazy loading)
│   │   ├── app.routes.server.ts# Configuración de renderizado SSR/Client/Prerender
│   │   └── app.ts              # Componente raíz
│   ├── environments/           # Variables de entorno (Supabase URL, Anon Key)
│   ├── index.html              # HTML base con meta tags SEO y JSON-LD (DASFusion + DASFusion Store)
│   ├── main.ts                 # Punto de entrada cliente
│   └── styles.css              # Sistema de diseño CSS, directivas Tailwind v4 y tokens
├── AGENTS.md                   # Directrices de desarrollo para agentes de IA y desarrolladores
├── angular.json                # Configuración del workspace de Angular CLI
├── package.json                # Dependencias y scripts de ejecución
└── tsconfig.json               # Configuración de compilación TypeScript
```

---

## 🚀 Instalación y Puesta en Marcha

### Prerrequisitos
- **Node.js**: `v20.x` o superior
- **npm**: `v10.x` o superior
- **Angular CLI**: `v21.x` (`npm install -g @angular/cli`)

### 1. Clonar el Repositorio e Instalar Dependencias
```bash
git clone <url-del-repositorio>
cd dasfusion-hub
npm install
```

### 2. Configurar Variables de Entorno
Crea o edita el archivo `src/environments/environment.ts` con las credenciales de tu proyecto en Supabase:

```typescript
export const environment = {
  production: false,
  supabaseUrl: 'https://tu-proyecto.supabase.co',
  supabaseAnonKey: 'tu-supabase-anon-key'
};
```

### 3. Configurar la Base de Datos en Supabase
Ejecuta en orden los scripts ubicados en `supabase/migrations/` desde el **SQL Editor** de tu panel de Supabase:
1. `20260929_create_quotes_table.sql`: Crea la tabla `quotes`, índices y políticas RLS.
2. `20261001_ensure_client_role_on_signup.sql`: Configura la columna `role` y trigger de registro automático en `profiles`.
3. `20261125_create_admin_module.sql`: Crea las tablas `collaborators` y `project_tasks`, añade `assigned_collaborator_id` a `projects`, habilita triggers de sincronización de roles y recálculo de avance Kanban, y configura las políticas RLS administrativas (`public.is_admin_user()`).

Para habilitar tu cuenta administradora inicial:
```sql
UPDATE public.profiles
SET role = 'admin'
WHERE id = (SELECT id FROM auth.users WHERE email = 'admin@dasfusion.ec');
```

### 4. Iniciar el Servidor de Desarrollo
```bash
npm start
# o alternativamente:
ng serve
```
Abre tu navegador en `http://localhost:4200/` (landing pública) o `http://localhost:4200/admin` (módulo administrativo).

### 5. Compilar para Producción
```bash
npm run build
```
Los artefactos compilados y prerenderizados se generarán en `dist/dasfusion-hub`.

---

## 📱 Contacto & Ecosistema Oficial

- **Sitio Web Principal:** [dasfusion.ec](https://dasfusion.ec)
- **Tienda Oficial (Tecnología, Telefonía Móvil y Audiovisuales):** [store.dasfusion.ec](https://www.store.dasfusion.ec)
- **Correo Electrónico de Proyectos:** [proyectos@dasfusion.ec](mailto:proyectos@dasfusion.ec)
- **WhatsApp Oficial:** [+593 98 714 8786](https://wa.me/593987148786)
- **Ubicación:** Ecuador — Servicios de Ingeniería de Software Global

---
*Desarrollado con excelencia por el equipo de ingeniería de **DASFusion Technologies**.*
