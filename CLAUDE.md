# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This repository is the starting point for **SOLTEC Analytics**, a multi-tenant SaaS BI/analytics platform. The complete product, architecture, data model, and roadmap specification lives in `docs/` (start at `docs/README.md`). Target stack: this frontend + Supabase (PostgreSQL, Auth, RLS, Edge Functions) + Vercel.

The current codebase is **TailAdmin Pro v2.2.2** — a React admin dashboard template built with React 19, TypeScript, Vite, and Tailwind CSS v4. It is a template/starting point: most data in components is hardcoded mock data, and there is no backend, API layer, or state management library yet.

## Commands

```bash
npm install          # use --legacy-peer-deps if peer-deps errors occur
npm run dev          # start Vite dev server
npm run build        # tsc -b && vite build (type-checks, then bundles)
npm run lint         # eslint .
npm run preview      # preview production build
```

There is no test framework configured. `npm run build` is the way to verify type-correctness across the project (Vite dev mode does not type-check).

## Architecture

### Routing (src/App.tsx)

All routes are declared flat in `src/App.tsx` using `react-router` v7 (imported from `"react-router"`, not `"react-router-dom"`). Routes are grouped under three layout shells:

- **`AppLayout`** (`src/layout/AppLayout.tsx`) — the main dashboard shell (sidebar + header). Almost all pages go here.
- **`AlternativeLayout`** — used for AI generator pages.
- **No layout** — auth pages (`/signin`, `/signup`, etc.) and error/status pages render standalone.

To add a page: create it under `src/pages/`, add a `<Route>` in `App.tsx` inside the appropriate layout, and add a nav entry in `src/layout/AppSidebar.tsx` if it should appear in the sidebar.

### Layout & Contexts

- `SidebarContext` (`src/context/SidebarContext.tsx`) drives sidebar expand/collapse/hover/mobile state; `AppLayout` shifts content margin based on it (`xl:ml-[290px]` vs `xl:ml-[90px]`).
- `ThemeContext` (`src/context/ThemeContext.tsx`) manages light/dark mode by toggling a `dark` class on `<html>`, persisted to localStorage. Dark styles use the Tailwind `dark:` variant (custom variant `&:is(.dark *)`).
- `PageMeta` / `AppWrapper` (`src/components/common/PageMeta.tsx`) wraps the app in `react-helmet-async`; each page sets its own title/description via `<PageMeta>`.

### Component Organization

- `src/components/ui/` — generic reusable primitives (button, modal, table, dropdown, badge, tooltip, etc.).
- `src/components/<feature>/` — feature-specific components grouped by domain matching the dashboards/pages (`ecommerce/`, `analytics/`, `crm/`, `saas/`, `logistics/`, `email/`, `chats/`, `invoice/`, etc.).
- `src/components/form/` — form primitives (`input/InputField`, `Select`, `Checkbox`, `Switch`, etc.) plus example forms.
- `src/pages/` — route components that compose feature components; they contain little logic themselves.

### Styling (Tailwind CSS v4)

There is no `tailwind.config.js` — all theme customization lives in `src/index.css` via the CSS-first `@theme` block: custom color scales (`brand-*`, `blue-light-*`, `gray-*`, `success-*`, `error-*`, `warning-*`, etc.), custom text sizes (`text-title-*`, `text-theme-*`), custom breakpoints (`2xsm`, `xsm`, `3xl`), and shadows. Use these tokens (e.g. `bg-brand-500`, `text-theme-sm`) rather than arbitrary values so components stay consistent with the design system. Font is Outfit.

Class merging uses `clsx` + `tailwind-merge` (see `src/utils/index.ts`).

### Icons & Charts

- SVG icons live in `src/icons/` and are imported as React components via `vite-plugin-svgr` (named export `ReactComponent`), re-exported centrally from `src/icons/index.ts`.
- Charts use ApexCharts via `react-apexcharts`. Maps use `@react-jvectormap`. Calendar uses FullCalendar. Drag-and-drop (kanban) uses `react-dnd`.
