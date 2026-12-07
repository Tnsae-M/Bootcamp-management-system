import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect } from 'vitest';
import authReducer from '../features/auth/authSlice';
import uiReducer from '../features/ui/uiSlice';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/card';
import { PageHeader } from '../components/common/PageHeader';
import { Sidebar } from '../components/layout/Sidebar';
import { Navbar } from '../components/layout/Navbar';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import AdminAuditLog from '../pages/admin/AdminAuditLog';

function createTestStore(activeRole = 'STUDENT') {
  return configureStore({
    reducer: { auth: authReducer, ui: uiReducer },
    preloadedState: {
      auth: {
        user: {
          id: 'u-1',
          fullName: 'Abebe Bikila',
          email: 'abebe@csec.astu.edu.et',
          isEmailVerified: true,
          roles: [activeRole],
        },
        token: null,
        isAuthenticated: true,
        loading: false,
        error: null,
        activeRole,
        isInitializing: false,
      },
    },
  });
}

describe('Tier 1 Card Primitive Seam', () => {
  it('renders Livery surface radius, subtle light/dark border, and soft elevation', () => {
    const html = renderToStaticMarkup(
      <Card>
        <CardHeader>
          <CardTitle>Cohort Summary</CardTitle>
        </CardHeader>
        <CardContent>Active learners</CardContent>
      </Card>
    );

    expect(html).toContain('rounded-2xl');
    expect(html).toContain('border-[var(--border-subtle)]');
    expect(html).toContain('dark:border-[var(--border)]');
    expect(html).toContain('shadow-[var(--shadow-soft)]');
    expect(html).toContain('hover:shadow-[var(--shadow-card)]');
    expect(html).toContain('p-5');
    expect(html).toContain('md:p-6');
  });
});

describe('Tier 2 PageHeader Seam', () => {
  it('omits subtitle paragraph when description is not provided', () => {
    const html = renderToStaticMarkup(<PageHeader title="Sessions" />);
    expect(html).toContain('<h1');
    expect(html).toContain('Sessions');
    expect(html).not.toContain('<p');
  });

  it('renders subtitle paragraph when description is provided', () => {
    const html = renderToStaticMarkup(
      <PageHeader
        title="Student Learning Hub"
        description="Track your sessions, tasks, and bootcamp progress."
      />
    );
    expect(html).toContain('<p');
    expect(html).toContain('Track your sessions, tasks, and bootcamp progress.');
  });
});

describe('Sidebar Shell Seam', () => {
  it('uses neutral Livery highlight pill on active nav item instead of primary blue', () => {
    const store = createTestStore('STUDENT');
    const html = renderToStaticMarkup(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/dashboard/student']}>
          <Sidebar
            mobileOpen={false}
            onMobileClose={() => {}}
            collapsed={false}
            onCollapseToggle={() => {}}
          />
        </MemoryRouter>
      </Provider>
    );

    expect(html).toContain('h-[72px]');
    const activeLinkMatch = html.match(/<a[^>]*href="\/dashboard\/student"[^>]*>/);
    expect(activeLinkMatch).not.toBeNull();
    const activeLinkTag = activeLinkMatch![0];
    expect(activeLinkTag).toContain('bg-[var(--surface-alt)]');
    expect(activeLinkTag).toContain('text-[var(--foreground)]');
    expect(activeLinkTag).toContain('font-semibold');
    expect(activeLinkTag).not.toContain('bg-[var(--primary)]');
  });
});

describe('Navbar & DashboardLayout Shell Seam', () => {
  it('removes global Breadcrumbs and uses 72px header height in Navbar', () => {
    const store = createTestStore('STUDENT');
    const html = renderToStaticMarkup(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/dashboard/student/sessions']}>
          <Navbar onMenuClick={() => {}} sidebarCollapsed={false} />
        </MemoryRouter>
      </Provider>
    );

    expect(html).toContain('h-[72px]');
    expect(html).not.toContain('aria-label="Breadcrumb"');
    expect(html).toContain('aria-label="Notifications"');
  });

  it('provides 88px/96px top clearance in DashboardLayout main content', () => {
    const store = createTestStore('DIVISION_ADMIN');
    const html = renderToStaticMarkup(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/dashboard/admin']}>
          <DashboardLayout />
        </MemoryRouter>
      </Provider>
    );

    expect(html).toContain('pt-[88px]');
    expect(html).toContain('md:pt-24');
  });
});

describe('AdminAuditLog Rendering Seam (P0 #4)', () => {
  it('renders actor.fullName and metadata fields returned by /api/audit', () => {
    const html = renderToStaticMarkup(
      <AdminAuditLog
        initialActivities={[
          {
            id: 'log-1',
            actorId: 'u-super',
            action: 'USER_UPDATED',
            targetType: 'USER',
            targetId: 'u-target',
            actor: { id: 'u-super', fullName: 'Tinsae Melkamu', email: 'tinsae@csec.astu.edu.et' },
            metadata: { targetUserId: 'u-target', roles: ['INSTRUCTOR'] },
            createdAt: '2026-12-07T10:00:00.000Z',
          },
        ]}
      />
    );

    expect(html).toContain('USER_UPDATED');
    expect(html).toContain('Tinsae Melkamu');
    expect(html).toContain('u-target');
    expect(html).not.toContain('System Automation');
  });
});
