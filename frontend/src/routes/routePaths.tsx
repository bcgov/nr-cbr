import {
  Dashboard as DashboardIcon,
  Inspection as InspectionIcon,
  Location as LocationIcon,
  Report as ReportIcon,
  UserAdmin as AdminIcon,
} from '@carbon/icons-react';
import { Navigate, type RouteObject } from 'react-router-dom';

import Layout from '@/components/Layout';
import AddSitePage from '@/pages/AddSite';
import AddStructurePage from '@/pages/AddStructure';
import AuthCallbackPage from '@/pages/AuthCallback';
import BulletinAdminPage from '@/pages/BulletinAdmin';
import DashboardPage from '@/pages/Dashboard';
import GlobalErrorPage from '@/pages/GlobalError';
import InspectionDetailPage from '@/pages/InspectionDetail';
import InspectionSearchPage from '@/pages/InspectionSearch';
import LandingPage from '@/pages/Landing';
import NewInspectionPage from '@/pages/NewInspection';
import NotFoundPage from '@/pages/NotFound';
import ReportPage from '@/pages/Reports/ReportPage';
import RoleErrorPage from '@/pages/RoleError';
import SiteDetailPage from '@/pages/SiteDetail';
import SiteSearchPage from '@/pages/SiteSearch';
import StructureDetailPage from '@/pages/StructureDetail';
import StructureSearchPage from '@/pages/StructureSearch';

import ProtectedRoute from './ProtectedRoute';

import type { ROLE_TYPE } from '@/context/auth/types';

import { LANDING_AFTER_LOGIN } from '@/constants/routes';
import { ROLE_CAPABILITIES } from '@/context/auth/types';
import { REPORTS } from '@/pages/Reports/reports';

/**
 * Route table. Three sets, selected by auth state in AppRoutes: public
 * (unauthenticated), no-role (authenticated but holding no recognised CBR group), and protected.
 *
 * <p>Site Search and Inspection Search are the protected destinations so far. The inventory they
 * grow into is in cbr-overview.local.md §5: site, structure (7 tabs), inspection, documents, 12
 * report criteria pages, 3 admin pages and the search pages; the sections they hang under are in
 * cbr-navigation.local.md §1.
 *
 * <p>An offline route set (getOfflineRoutes / getOfflineMenuEntries), served when the device is
 * offline, is needed once the offline inspection flow lands
 * (§11, §16); {@link getOfflineMenuEntries} returns empty for now rather than pointing at routes
 * that do not exist.
 */
export type RouteDescription = {
  id: string;
  path: string;
  element: React.ReactNode;
  icon?: React.ComponentType;
  isSideMenu: boolean;
  children?: RouteDescription[];
  roles?: ROLE_TYPE[];
  /**
   * Pages off the menu that belong to this entry, as route patterns relative to the parent — the
   * side nav highlights the entry on them too: a structure's page under Structure Search, a site's
   * under Site Search.
   */
  activeFor?: string[];
} & RouteObject;

export type MenuItem = Pick<RouteDescription, 'id' | 'path' | 'icon' | 'activeFor'> & {
  children?: MenuItem[];
};

// --- Route arrays --------------------------------------------------------

/** Unauthenticated routes — shown when the user is not logged in. */
export const PUBLIC_ROUTES: RouteDescription[] = [
  {
    path: '/',
    id: 'Landing',
    element: <LandingPage />,
    isSideMenu: false,
  },
  {
    path: '/unauthorized',
    id: 'Unauthorized',
    element: <RoleErrorPage />,
    isSideMenu: false,
  },
  {
    // OAuth redirect target. AuthCallbackPage performs the authorization-code exchange, which is
    // what creates the session — hence its place in the PUBLIC table rather than the protected one.
    //
    // ORDER IS LOAD-BEARING: it must sit above the '*' catch-all below, which would otherwise match
    // the callback URL (arriving as /authCallback?code=…&state=…) and render Not Found before the
    // code could be spent.
    path: '/authCallback',
    id: 'Auth callback',
    element: <AuthCallbackPage />,
    isSideMenu: false,
  },
  {
    path: '*',
    id: 'Not Found',
    element: <NotFoundPage />,
    isSideMenu: false,
  },
];

/**
 * Routes for a user who authenticated through FAM but holds no recognised CBR group. They get the
 * role-error page rather than a 404, so the message says "ask for access" not "no such page".
 */
export const NO_ROLE_ROUTES: RouteDescription[] = [
  {
    path: '/unauthorized',
    id: 'Unauthorized',
    element: <RoleErrorPage />,
    isSideMenu: false,
  },
  {
    path: '*',
    id: 'Unauthorized',
    element: <Navigate to="/unauthorized" replace />,
    isSideMenu: false,
  },
];

/** Routes for an authenticated user holding at least one CBR role. */
export const PROTECTED_ROUTES: RouteDescription[] = [
  {
    path: '/',
    id: 'Home',
    element: <Navigate to={LANDING_AFTER_LOGIN} replace />,
    isSideMenu: false,
  },
  {
    // OAuth redirect target — once the session exists, bounce off the callback URL to home. (The
    // exchange itself happens on the public route above; this entry only catches a reload of the
    // callback URL by an already-signed-in user.)
    path: '/authCallback',
    id: 'Auth callback',
    element: <Navigate to={LANDING_AFTER_LOGIN} replace />,
    isSideMenu: false,
  },
  {
    // Where a signed-in user lands (LANDING_AFTER_LOGIN): the administrator's bulletin, as legacy's
    // welcome page. First in the menu, ahead of legacy's sections.
    path: '/dashboard',
    id: 'Dashboard',
    icon: DashboardIcon,
    element: (
      <ProtectedRoute>
        <Layout>
          <DashboardPage />
        </Layout>
      </ProtectedRoute>
    ),
    isSideMenu: true,
    roles: [...ROLE_CAPABILITIES.read],
  },
  {
    // Inventory — the legacy menu's first section (cbr-navigation.local.md §1).
    //
    // `children` here is NAV structure, not router structure. getProtectedRoutes() flattens it
    // before the router ever sees it (see the note there): a route carrying both an `element` and
    // `children` is a react-router *layout* route, whose element must render an <Outlet/> for the
    // children to appear. This element is a redirect, so the children would never render — and
    // since the redirect targets a child, the two would bounce off each other forever and the
    // screen would stay blank.
    //
    // The element below is what /inventory itself resolves to, so the parent path lands on the
    // first child rather than on nothing.
    path: '/inventory',
    id: 'Inventory',
    icon: LocationIcon,
    element: <Navigate to="/inventory/site-search" replace />,
    isSideMenu: true,
    children: [
      {
        // First in the Inventory menu (business, 2026-12-01) — legacy had it second, between Site
        // Search and Structure Search (cbr-navigation.local.md §1). /inventory still lands on Site
        // Search, which every reader holds.
        //
        // TWO GATES, as legacy has: the link points at `/showSite` but the menu wraps it in
        // `<cbr:authorize grantedAction="/addSite">`, so both view *and* create are needed for it
        // to appear — the link opens a blank form, and offering that to someone who cannot save it
        // is a dead end. `/showSite` sits at the GENERAL floor and `/addSite` at LEVEL_2, and the
        // profiles nest, so the pair resolves to LEVEL_2. That is `destructive` here, which is
        // named for its commonest members but is defined as exactly the LEVEL_2 privilege set —
        // add site included. It excludes CBR_ADMIN, which holds `/showSite` and writes nothing.
        path: 'add-site',
        id: 'Add Site',
        element: (
          <ProtectedRoute>
            <Layout>
              <AddSitePage />
            </Layout>
          </ProtectedRoute>
        ),
        isSideMenu: true,
        roles: [...ROLE_CAPABILITIES.destructive],
      },
      {
        path: 'site-search',
        id: 'Site Search',
        // A site's page, and Add Structure from it.
        activeFor: ['site/:siteId', 'site/:siteId/add-structure'],
        element: (
          <ProtectedRoute>
            <Layout>
              <SiteSearchPage />
            </Layout>
          </ProtectedRoute>
        ),
        isSideMenu: true,
        // Legacy gate: /showSiteSearch, which every role that can read holds.
        roles: [...ROLE_CAPABILITIES.read],
      },
      {
        // After Site Search, as in the legacy Inventory menu (cbr-navigation.local.md §1).
        path: 'structure-search',
        id: 'Structure Search',
        // A structure's page.
        activeFor: ['structure/:structureId'],
        element: (
          <ProtectedRoute>
            <Layout>
              <StructureSearchPage />
            </Layout>
          </ProtectedRoute>
        ),
        isSideMenu: true,
        // Legacy gate: /showStructureSearch, which every role that can read holds.
        roles: [...ROLE_CAPABILITIES.read],
      },
      {
        // Reached from Site Detail's Add Structure button, not from the side menu.
        path: 'site/:siteId/add-structure',
        id: 'Add Structure',
        element: (
          <ProtectedRoute>
            <Layout>
              <AddStructurePage />
            </Layout>
          </ProtectedRoute>
        ),
        isSideMenu: false,
        // Level 2 and up: legacy showed the button at Level 1 (/level1Access), but only Level 2
        // could type the Structure # it needs. Site Detail shows the button to the same roles.
        roles: [...ROLE_CAPABILITIES.destructive],
      },
      {
        // Reached from a structure number in Structure Search, not from the side menu. The
        // parameter is CROSSING_STRUCTURE_ID. A placeholder for now — see the page.
        path: 'structure/:structureId',
        id: 'Structure',
        element: (
          <ProtectedRoute>
            <Layout>
              <StructureDetailPage />
            </Layout>
          </ProtectedRoute>
        ),
        isSideMenu: false,
        // Legacy gate: /showStructure. A user who can find a structure can open it.
        roles: [...ROLE_CAPABILITIES.read],
      },
      {
        // Reached from a site number in the search results, not from the side menu — hence
        // isSideMenu false. The parameter is the CROSSING_SITE_ID, a natural key of up to 14
        // characters rather than a sequence, so it is a string and always will be.
        path: 'site/:siteId',
        id: 'Site',
        element: (
          <ProtectedRoute>
            <Layout>
              <SiteDetailPage />
            </Layout>
          </ProtectedRoute>
        ),
        isSideMenu: false,
        // Legacy gate: /showSite. Same capability as the search that leads here — a user who can
        // find a site can open it.
        roles: [...ROLE_CAPABILITIES.read],
      },
    ],
  },
  {
    // Inspection — the legacy menu's second section (cbr-navigation.local.md §1). Same shape as
    // Inventory above: `children` is nav structure that getProtectedRoutes() flattens, and the
    // element is the redirect /inspection itself resolves to.
    //
    // Two further legacy items hang here once they exist: Add Inspection (`/showInspection` **and**
    // `/saveInspection` — both gates, so the blank form is not offered to someone who cannot save
    // it) and Download Offline Client (`/showOfflineInspection`).
    path: '/inspection',
    id: 'Inspection',
    icon: InspectionIcon,
    element: <Navigate to="/inspection/inspection-search" replace />,
    isSideMenu: true,
    children: [
      {
        path: 'inspection-search',
        id: 'Inspection Search',
        // An inspection's page. A new one is Add Inspection's, below.
        activeFor: [':inspectionId'],
        element: (
          <ProtectedRoute>
            <Layout>
              <InspectionSearchPage />
            </Layout>
          </ProtectedRoute>
        ),
        isSideMenu: true,
        // Legacy gate: /showInspectionSearch, which sits at the GENERAL floor alongside
        // /showSiteSearch — every role that can read holds it.
        roles: [...ROLE_CAPABILITIES.read],
      },
      {
        // Second in the legacy Inspection menu, after Inspection Search (cbr-navigation.local.md
        // §1). Also reached from a structure's Inspections tab — Add Routine / Add Unplanned
        // Inspection — with `?structureId=&type=ROUT|UNP`, which fix the structure and type.
        // Ranked above `:inspectionId` by react-router, a static segment winning over a parameter.
        path: 'new',
        id: 'Add Inspection',
        element: (
          <ProtectedRoute>
            <Layout>
              <NewInspectionPage />
            </Layout>
          </ProtectedRoute>
        ),
        isSideMenu: true,
        // Legacy gate: the menu entry is /showInspection + /saveInspection — both, so the blank form
        // is not offered to someone who cannot save it — which is Level 1 and up; not CBR_ADMIN.
        // From the tab: inspection-write for Unplanned, edit for Routine.
        roles: [...ROLE_CAPABILITIES.inspectionWrite],
      },
      {
        // Reached from an inspection in Inspection Search or on a structure's Inspections tab, not
        // from the side menu. The parameter is INSPECTION_ID. Read only for now — see the page.
        path: ':inspectionId',
        id: 'Inspection Detail',
        element: (
          <ProtectedRoute>
            <Layout>
              <InspectionDetailPage />
            </Layout>
          </ProtectedRoute>
        ),
        isSideMenu: false,
        // Legacy gate: /showInspection, at the GENERAL floor — every role that can read holds it.
        roles: [...ROLE_CAPABILITIES.read],
      },
    ],
  },
  {
    // Reports — the legacy menu's third section, eleven reports as its children, as legacy listed
    // them (cbr-navigation.local.md §1). Same shape as Inventory above. Each page is a placeholder
    // until its report is built.
    path: '/reports',
    id: 'Reports',
    icon: ReportIcon,
    element: <Navigate to={`/reports/${REPORTS[0].path}`} replace />,
    isSideMenu: true,
    children: REPORTS.map((report) => ({
      path: report.path,
      id: report.name,
      element: (
        <ProtectedRoute>
          <Layout>
            <ReportPage path={report.path} name={report.name} />
          </Layout>
        </ProtectedRoute>
      ),
      isSideMenu: true,
      // Legacy gate: each report's /show…Report privilege, at the GENERAL floor — every role that
      // can read holds them (cbr-navigation.local.md §4).
      roles: [...ROLE_CAPABILITIES.read],
    })),
  },
  {
    // Administration — the legacy menu's fourth section (cbr-navigation.local.md §1), after
    // Reports. Inspection Reviewers joins Bulletin Message here when it is built. Same shape as
    // Inventory above.
    path: '/admin',
    id: 'Administration',
    icon: AdminIcon,
    element: <Navigate to="/admin/bulletin-message" replace />,
    isSideMenu: true,
    children: [
      {
        path: 'bulletin-message',
        id: 'Bulletin Message',
        // Gated on the route too, not only hidden from the menu: a page that saves for
        // administrators alone is not one to open by typing its address.
        element: (
          <ProtectedRoute roles={[...ROLE_CAPABILITIES.admin]}>
            <Layout>
              <BulletinAdminPage />
            </Layout>
          </ProtectedRoute>
        ),
        isSideMenu: true,
        // Legacy gate: /showBulletinAdmin, the ADMINISTRATOR role's alone.
        roles: [...ROLE_CAPABILITIES.admin],
      },
    ],
  },
  {
    path: '/unauthorized',
    id: 'Unauthorized',
    element: <RoleErrorPage />,
    isSideMenu: false,
  },
  {
    path: '*',
    id: 'Not Found',
    element: (
      <Layout>
        <NotFoundPage />
      </Layout>
    ),
    isSideMenu: false,
  },
];

// --- Accessors -----------------------------------------------------------

/** Returns the public (unauthenticated) route array. */
export const getPublicRoutes = (): RouteDescription[] => guarded(PUBLIC_ROUTES, PLAIN_ERROR);

/** Returns the route array for an authenticated user with no recognised role. */
export const getNoRoleRoutes = (): RouteDescription[] => guarded(NO_ROLE_ROUTES, PLAIN_ERROR);

/**
 * Gives every route an error boundary.
 *
 * <p>React-router only routes an error to the {@link RouteObject#errorElement} of the route that
 * threw, or the nearest one above it. These routes are flat and siblings, so an `errorElement` on
 * the `*` catch-all — which is where the two in this file used to sit — covers nothing but the
 * catch-all itself. Every real page was unprotected, and a throw inside one fell through to
 * react-router's built-in screen: "Unexpected Application Error!", the message, a stack trace, and
 * a note addressed to the developer. That is what a user saw when a search result with no
 * inspection date reached the results table.
 *
 * <p>Applied here rather than repeated on each route so that a page added later cannot forget it.
 * A route that wants its own handling can still set `errorElement` itself — this only fills the gap.
 *
 * <p>Covering the public and no-role sets as well as the protected one costs nothing and means a crash on the
 * landing page is not the raw react-router screen either.
 *
 * @param errorElement what to show instead of the route — see {@link CHROME_ERROR} and
 *                     {@link PLAIN_ERROR}, which differ only in whether the app chrome survives
 */
const guarded = (routes: RouteDescription[], errorElement: React.ReactNode): RouteDescription[] =>
  routes.map((route) => ({ errorElement, ...route }));

/**
 * The error page with the header and side nav still around it, for route sets whose pages carry a
 * {@link Layout} of their own.
 *
 * <p>This is the difference between a contained failure and a dead end. Each protected page
 * supplies its own `Layout`, so when react-router swaps the failed route for its error element the
 * navigation goes with it; wrapping it back keeps every other screen one click away.
 */
const CHROME_ERROR = (
  <Layout>
    <GlobalErrorPage />
  </Layout>
);

/**
 * The error page on its own, for the public and no-role sets.
 *
 * <p>Their pages render without a {@link Layout} — a signed-out user has no side nav to show and no
 * screens to navigate to — so wrapping here would put app chrome in front of someone who has not
 * signed in.
 */
const PLAIN_ERROR = <GlobalErrorPage />;

/**
 * The protected routes, flattened for react-router.
 *
 * <p>PROTECTED_ROUTES is a nav tree: a section like Inventory carries its pages as `children` so
 * {@link getMenuEntries} can render a nested side-nav menu. React-router reads `children`
 * differently — as a layout route whose element must render an `<Outlet/>` — so the tree is
 * flattened here rather than handed over as-is. Every child becomes a top-level route at its
 * absolute path, and the parent keeps its own path as an index redirect.
 *
 * <p>Flattening rather than nesting on purpose: each page already wraps itself in `<Layout>`, so a
 * real layout route would wrap them twice.
 */
export const getProtectedRoutes = (): RouteDescription[] =>
  guarded(
    PROTECTED_ROUTES.flatMap((route) => {
      if (!route.children?.length) return [route];

      const { children, ...parent } = route;
      return [
        parent,
        ...children.map((child) => ({
          ...child,
          // Children carry a path relative to their section, the same way the side nav joins them.
          path: `${route.path}/${child.path}`,
        })),
      ];
    }),
    CHROME_ERROR,
  );

/**
 * Side-nav entries for the given roles: the protected routes flagged `isSideMenu` whose `roles`
 * restriction (if any) the user satisfies.
 */
export const getMenuEntries = (roles: string[]): MenuItem[] => {
  const permitted = (route: RouteDescription) =>
    !route.roles || route.roles.some((r) => roles.includes(r));

  return (
    PROTECTED_ROUTES.filter((route) => route.isSideMenu)
      .filter(permitted)
      .map(({ id, path, icon, children }) => ({
        id,
        path,
        icon,
        children: children
          ?.filter((child) => child.isSideMenu)
          .filter(permitted)
          .map(({ id: childId, path: childPath, icon: childIcon, activeFor }) => ({
            id: childId,
            path: childPath,
            icon: childIcon,
            activeFor,
          })),
      }))
      // A parent whose children are all filtered out is dropped rather than rendered empty. The
      // legacy menu got this wrong — MenuTag writes the section header before testing whether any
      // item survived authorization, so an administrator saw four empty section headings above two
      // working links (cbr-navigation.local.md §3). Fixed by construction here.
      .filter((entry) => !entry.children || entry.children.length > 0)
  );
};

/**
 * Side-nav entries while the device is offline. Empty until the offline inspection flow exists —
 * an offline nav pointing at online-only screens would be worse than none.
 */
export const getOfflineMenuEntries = (): MenuItem[] => [];
