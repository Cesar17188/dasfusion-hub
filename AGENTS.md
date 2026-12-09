# 🤖 AGENTS.md — Directrices de Desarrollo para Agentes de IA en DASFusion Hub

Este documento define las reglas de arquitectura, estándares de código, patrones de diseño y restricciones que todos los agentes de inteligencia artificial y desarrolladores deben seguir rigurosamente al mantener, extender o refactorizar el código base de **DASFusion Hub**.

---

## 🏛️ 1. Arquitectura General y Filosofía de Diseño

- **Mobile-First por Defecto:** Todas las vistas, formularios, barras de navegación, paneles promocionales y componentes modales deben diseñarse y probarse comenzando por resoluciones móviles (`< 640px`) y escalando progresivamente hacia escritorio (`sm`, `md`, `lg`, `xl`).
- **Alineación con Sistema de Tokens:** Usar los tokens de diseño definidos en `src/styles.css` (`--color-surface`, `--color-surface-container`, `--color-primary`, `--color-tertiary`, `--color-on-surface`, `--color-outline-variant`, etc.). Evitar colores hexadecimales quemados directamente en el HTML sin coherencia.
- **Rendimiento y SSR Híbrido:** La aplicación utiliza Angular con Server-Side Rendering (SSR) y Prerendering configurado en `src/app/app.routes.server.ts`:
  - Las rutas privadas y dinámicas del módulo administrativo (`/admin` y `/admin/**`) deben mantenerse con `RenderMode.Client`.
  - Las rutas públicas utilizan `RenderMode.Prerender`.
  - Todo acceso a APIs del navegador (`window`, `localStorage`, `sessionStorage`, `navigator`) debe estar protegido mediante `typeof window !== 'undefined'` o `isPlatformBrowser`.
- **SEO, AEO y Tripletas Semánticas:**
  - La redacción en secciones públicas (como el Hero y el panel de **DASFusion Store**) debe aplicar buenas prácticas de SEO y AEO redactando **tripletas semánticas de forma natural** dentro del copy, **sin agregar cuadros de diálogo técnicos extra** para exponer tripletas al usuario.
  - Mantener sincronizados los datos estructurados `Schema.org` (microdatos HTML + JSON-LD en `src/index.html`) y los archivos de indexación en `public/sites.xml`, `public/sitemap.xml` y `public/robots.txt`.
  - Nunca indexar rutas privadas (`/admin`, `/portal`, `/auth`) en `sites.xml`, `sitemap.xml` ni permitir su rastreo en `robots.txt`.
  - Evitar duplicar bloques HTML para móvil/escritorio cuando pueda resolverse con ordenamiento CSS Grid (`order-*`, `lg:order-0`, `lg:col-span-*`) para prevenir contenido duplicado en SEO/AEO y lectores de pantalla.

---

## 🅰️ 2. Estándares de Angular (v21+)

### 🧩 Componentes y Módulos
- **Standalone Components:** Todos los componentes, directivas y pipes deben ser componentes independientes (*standalone*).
- **Inyección de Dependencias:** Usar la función moderna `inject()` en lugar de la inyección por constructor.
- **Detección de Cambios:** Preferir `ChangeDetectionStrategy.OnPush` en componentes que manejan estado puramente reactivo mediante Signals.
- **Flujo de Control Nativo:** Usar exclusivamente la sintaxis moderna de control de flujo de Angular (`@if`, `@else if`, `@else`, `@for (item of list; track item.id)`, `@switch`). **Prohibido** utilizar directivas obsoletas como `*ngIf`, `*ngFor` o `*ngSwitch`.
- **Formularios Reactivos:** Utilizar `ReactiveFormsModule` con validaciones tipadas (`Validators.required`, `Validators.email`, `Validators.minLength`, etc.).

### ⚡ Gestión de Estado con Signals
- **Reactividad Fina:** Utilizar `signal()`, `computed()` y `effect()` para el manejo de estado local y global (ej. `AuthService`, `AdminService`, `ClientProjectService`).
- **Inmutabilidad:** No mutar directamente las señales; utilizar `.set(nuevoValor)` o `.update(val => ...)` para transformaciones de estado predecibles.
- **Suscripciones Seguras:** Limpiar o desacoplar canales en tiempo real (`RealtimeChannel`) en `ngOnDestroy` y evitar suscripciones manuales no gestionadas a Observables.

---

## 🎨 3. Estilos, TailwindCSS v4 y Experiencia de Usuario (UX)

- **TailwindCSS v4 y Clases Canónicas:** Este proyecto utiliza Tailwind v4. Usar siempre clases compuestas y canónicas modernas (ej. `bg-linear-to-r`, `shrink-0`, `backdrop-blur-md`, `outline-hidden`, `lg:order-0` en lugar de `lg:order-none`).
- **Capas CSS (`@layer components` vs `@layer utilities`):** Las clases reutilizables en `src/styles.css` (`.das-input`, `.das-card`, `.btn-primary`, `.btn-secondary`, `.das-chip`) deben vivir dentro de `@layer components` para permitir que utilidades de Tailwind (`pl-10`, `pr-11`, `py-2`, etc.) sobrescriban propiedades sin conflictos de especificidad.
- **Inputs, Iconos & Formularios Móviles:**
  - Para evitar el zoom automático no deseado en dispositivos iOS / Safari móvil, los inputs de texto deben tener un tamaño de fuente mínimo de `16px` (`text-base`) o estar estilizados con `.das-input`.
  - Cuando un campo incluya iconos (usuario, candado, visibilidad de contraseña), preferir contenedores `flex items-center` con los iconos fuera del `<input>` para impedir cualquier solapamiento con el texto ingresado.
- **Accesibilidad (a11y):**
  - Todos los botones interactivos e hipervínculos deben tener etiquetas legibles o atributos `aria-label` descriptivos.
  - Contrastes de color acordes a los lineamientos WCAG AA.
  - Indicadores visuales de foco (`focus:ring-2`, `focus:outline-hidden`).
- **Scroll Suave y Márgenes de Anclaje:** Mantener configurado `scroll-margin-top: 5rem` en las secciones de la página con identificador para evitar que la barra de navegación fija cubra los encabezados al hacer clic en enlaces de navegación.

---

## 🗄️ 4. Base de Datos, Roles y Supabase

### 📋 Modelado y Tipado
- Cualquier nueva tabla o modificación de columnas en Supabase debe reflejarse inmediatamente en:
  1. `src/app/core/models/database.types.ts` (y modelos de dominio como `admin.model.ts` o `client-project.model.ts`).
  2. Scripts de migración idempotentes en `supabase/migrations/` (con sintaxis SQL estándar de PostgreSQL).
  3. Métodos tipados en `src/app/core/services/supabase.service.ts`.

### 🛡️ Seguridad, Roles y Row Level Security (RLS)
- **RLS Obligatorio:** Ninguna tabla debe exponerse sin Row Level Security habilitado.
- **Roles soportados:** `admin`, `project_admin`, `developer` y `client` en `public.profiles`; `developer` y `project_admin` en `public.collaborators`.
- **Acceso Administrativo (`/admin`):**
  - Protegido en frontend con `adminGuard` y `adminGuestGuard` (`src/app/core/guards/admin.guard.ts`) y en base de datos mediante la función `public.is_admin_user()`.
  - Los cambios de rol en `public.collaborators` (`developer` ↔ `project_admin`) se sincronizan automáticamente con `public.profiles` mediante trigger PostgreSQL.
  - Los cambios de estado en `public.project_tasks` (tablero Kanban por proyecto) recalculan y persisten automáticamente `projects.progress_percentage`.
- **Políticas de Cliente:**
  - Las políticas de lectura (`SELECT`) deben restringirse al propietario del registro (`auth.uid() = user_id`), al correo autenticado o a administradores (`public.is_admin_user()`), excepto para catálogos públicos.
  - Las políticas de inserción (`INSERT`) para cotizaciones y leads deben permitir usuarios autenticados y anónimos verificando la integridad de datos.

### 🔔 Notificaciones, Mensajería y Ecosistema DASFusion
- Las cotizaciones y solicitudes críticas deben integrarse con:
  - Base de datos (`projects` y `quotes`).
  - WhatsApp oficial de DASFusion (`+593 98 714 8786`).
  - Correo electrónico de soporte de ingeniería (`proyectos@dasfusion.ec`).
- Ecosistema web oficial enlazado:
  - Sitio principal: `https://dasfusion.ec`
  - Tienda oficial de tecnología, telefonía móvil y audiovisuales: `https://www.store.dasfusion.ec`

---

## 🛠️ 5. Flujo de Trabajo y Buenas Prácticas de Código

1. **Compilación Limpia:** Antes de dar por finalizada una tarea, verificar que `npm run build` o `ng build` se ejecute con código de salida 0 y sin errores de TypeScript o SSR.
2. **Preservación de Lógica Previa:** No eliminar funcionalidades existentes ni comentarios explicativos a menos que el usuario lo solicite de manera explícita.
3. **Manejo de Errores Descriptivo:** Presentar mensajes claros y amigables al usuario final cuando ocurran fallas de red, migraciones pendientes o autenticación, evitando exponer stacktraces en bruto en la interfaz.

---
*Directrices vigentes para el desarrollo y mantenimiento continuo de DASFusion Hub.*
