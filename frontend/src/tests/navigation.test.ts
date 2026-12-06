import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect } from 'vitest';
import { Award, CalendarDays, FolderKanban } from 'lucide-react';
import authReducer from '../features/auth/authSlice';
import uiReducer from '../features/ui/uiSlice';
import { ProtectedRoute, hasRequiredRole } from '../components/layout/ProtectedRoute';
import {
  getNavForRole,
  getDashboardRoot,
  getNotificationsRoute,
} from '../config/navigation';

describe('Navigation Seam - getNavForRole', () => {
  it('returns admin navigation structure for SUPER_ADMIN', () => {
    const nav = getNavForRole('SUPER_ADMIN');
    expect(nav).toBeDefined();
    expect(nav.length).toBeGreaterThan(0);
    const allItems = nav.flatMap((s) => s.items);
    const allLabels = allItems.map((i) => i.label);
    expect(allLabels).toContain('Dashboard');
    expect(allLabels).toContain('Divisions');
    expect(allLabels).toContain('Bootcamps');
    expect(allLabels).toContain('Sessions');
    expect(allLabels).toContain('Users');
    expect(allLabels).toContain('Reports');
    expect(allLabels).toContain('Audit Log');

    const sessionsItem = allItems.find((i) => i.label === 'Sessions');
    expect(sessionsItem).toMatchObject({
      label: 'Sessions',
      to: '/dashboard/admin/sessions',
      icon: CalendarDays,
    });

    const inductionItem = allItems.find((i) => i.label === 'Induction');
    expect(inductionItem).toMatchObject({
      label: 'Induction',
      to: '/dashboard/admin/induction',
      icon: Award,
    });
  });

  it('returns division-scoped navigation structure for DIVISION_ADMIN without Divisions or Audit Log', () => {
    const nav = getNavForRole('DIVISION_ADMIN');
    const allItems = nav.flatMap((s) => s.items);
    const allLabels = allItems.map((i) => i.label);
    expect(allLabels).toContain('Dashboard');
    expect(allLabels).toContain('Bootcamps');
    expect(allLabels).toContain('Sessions');
    expect(allLabels).toContain('Users');
    expect(allLabels).toContain('Enrollments');
    expect(allLabels).toContain('Reports');
    expect(allLabels).toContain('Notifications');
    expect(allLabels).not.toContain('Divisions');
    expect(allLabels).not.toContain('Audit Log');

    const sessionsItem = allItems.find((i) => i.label === 'Sessions');
    expect(sessionsItem).toMatchObject({
      label: 'Sessions',
      to: '/dashboard/admin/sessions',
      icon: CalendarDays,
    });

    const inductionItem = allItems.find((i) => i.label === 'Induction');
    expect(inductionItem).toMatchObject({
      label: 'Induction',
      to: '/dashboard/admin/induction',
      icon: Award,
    });
  });

  it('returns instructor navigation structure for INSTRUCTOR', () => {
    const nav = getNavForRole('INSTRUCTOR');
    const allItems = nav.flatMap((s) => s.items);
    const allLabels = allItems.map((i) => i.label);
    expect(allLabels).toContain('Teaching Hub');
    expect(allLabels).toContain('Sessions');
    expect(allLabels).toContain('Tasks');
    expect(allLabels).toContain('Submissions');
    expect(allLabels).toContain('Attendance');

    const sessionsItem = allItems.find((i) => i.label === 'Sessions');
    expect(sessionsItem?.icon).toBe(CalendarDays);
    expect(sessionsItem?.icon).not.toBe(FolderKanban);
  });

  it('returns student navigation structure for STUDENT', () => {
    const nav = getNavForRole('STUDENT');
    const allItems = nav.flatMap((s) => s.items);
    const allLabels = allItems.map((i) => i.label);
    expect(allLabels).toContain('My Dashboard');
    expect(allLabels).toContain('Enrolled Bootcamps');
    expect(allLabels).toContain('Progress');
    expect(allLabels).toContain('Sessions');
    expect(allLabels).toContain('Tasks');

    const sessionsItem = allItems.find((i) => i.label === 'Sessions');
    expect(sessionsItem?.icon).toBe(CalendarDays);
    expect(sessionsItem?.icon).not.toBe(FolderKanban);
  });

  it('returns guest navigation for GUEST or missing role', () => {
    const guestNav = getNavForRole('GUEST');
    const allLabels = guestNav.flatMap((s) => s.items.map((i) => i.label));
    expect(allLabels).toContain('Available Bootcamps');
    expect(allLabels).toContain('My Applications');
    expect(allLabels).toContain('Profile');

    const fallbackNav = getNavForRole(null);
    expect(fallbackNav).toEqual(guestNav);
  });
});

describe('Navigation Seam - getDashboardRoot', () => {
  it('resolves correct root path for each canonical role', () => {
    expect(getDashboardRoot('SUPER_ADMIN')).toBe('/dashboard/admin');
    expect(getDashboardRoot('DIVISION_ADMIN')).toBe('/dashboard/admin');
    expect(getDashboardRoot('INSTRUCTOR')).toBe('/dashboard/instructor');
    expect(getDashboardRoot('STUDENT')).toBe('/dashboard/student');
    expect(getDashboardRoot('GUEST')).toBe('/dashboard/guest');
  });

  it('falls back to guest dashboard when role is undefined or invalid', () => {
    expect(getDashboardRoot(undefined)).toBe('/dashboard/guest');
    expect(getDashboardRoot('UNKNOWN_ROLE')).toBe('/dashboard/guest');
  });
});

describe('Navigation Seam - getNotificationsRoute', () => {
  it('resolves role-scoped notification routes for each canonical role', () => {
    expect(getNotificationsRoute('SUPER_ADMIN')).toBe('/dashboard/admin/notifications');
    expect(getNotificationsRoute('DIVISION_ADMIN')).toBe('/dashboard/admin/notifications');
    expect(getNotificationsRoute('INSTRUCTOR')).toBe('/dashboard/instructor/notifications');
    expect(getNotificationsRoute('STUDENT')).toBe('/dashboard/student/notifications');
    expect(getNotificationsRoute('GUEST')).toBe('/dashboard/guest/applications');
  });

  it('falls back to guest applications when role is missing or unknown', () => {
    expect(getNotificationsRoute(null)).toBe('/dashboard/guest/applications');
    expect(getNotificationsRoute(undefined)).toBe('/dashboard/guest/applications');
    expect(getNotificationsRoute('UNKNOWN')).toBe('/dashboard/guest/applications');
  });
});

describe('ProtectedRoute Seam - Role Partitioning', () => {
  const renderRouteForRole = (activeRole: string, requiredRole: string | string[]) => {
    const store = configureStore({
      reducer: { auth: authReducer, ui: uiReducer },
      preloadedState: {
        auth: {
          user: {
            id: 'u-1',
            fullName: 'Test User',
            email: 'test@csec.astu.edu.et',
            isEmailVerified: true,
            roles: [activeRole],
          },
          token: 'tok',
          isAuthenticated: true,
          loading: false,
          error: null,
          activeRole,
          isInitializing: false,
        },
      },
    });

    return renderToStaticMarkup(
      React.createElement(
        Provider,
        { store, children: null },
        React.createElement(
          MemoryRouter,
          { initialEntries: ['/dashboard/admin/divisions'] },
          React.createElement(
            Routes,
            null,
            React.createElement(Route, {
              path: '/dashboard/admin/divisions',
              element: React.createElement(
                ProtectedRoute,
                { requiredRole: requiredRole as any, children: React.createElement('div', null, 'Allowed Content') }
              ),
            }),
            React.createElement(Route, {
              path: '/dashboard/admin',
              element: React.createElement('div', null, 'Admin Fallback'),
            }),
            React.createElement(Route, {
              path: '/',
              element: React.createElement('div', null, 'Root Fallback'),
            })
          )
        )
      )
    );
  };

  it('blocks DIVISION_ADMIN from SUPER_ADMIN-only routes and allows SUPER_ADMIN', () => {
    expect(hasRequiredRole('DIVISION_ADMIN', 'SUPER_ADMIN')).toBe(false);
    expect(hasRequiredRole('SUPER_ADMIN', 'SUPER_ADMIN')).toBe(true);

    const divAdminHtml = renderRouteForRole('DIVISION_ADMIN', 'SUPER_ADMIN');
    expect(divAdminHtml).not.toContain('Allowed Content');

    const superAdminHtml = renderRouteForRole('SUPER_ADMIN', 'SUPER_ADMIN');
    expect(superAdminHtml).toContain('Allowed Content');
  });

  it('supports requiredRole as string[]', () => {
    expect(hasRequiredRole('DIVISION_ADMIN', ['SUPER_ADMIN', 'DIVISION_ADMIN'])).toBe(true);
    expect(hasRequiredRole('STUDENT', ['SUPER_ADMIN', 'DIVISION_ADMIN'])).toBe(false);

    const divAdminHtml = renderRouteForRole('DIVISION_ADMIN', ['SUPER_ADMIN', 'DIVISION_ADMIN']);
    expect(divAdminHtml).toContain('Allowed Content');

    const studentHtml = renderRouteForRole('STUDENT', ['SUPER_ADMIN', 'DIVISION_ADMIN']);
    expect(studentHtml).not.toContain('Allowed Content');
  });

  it('partitions INSTRUCTOR, STUDENT, and GUEST portals while allowing SUPER_ADMIN and shared profile', () => {
    expect(hasRequiredRole('INSTRUCTOR', 'INSTRUCTOR')).toBe(true);
    expect(hasRequiredRole('STUDENT', 'INSTRUCTOR')).toBe(false);
    expect(hasRequiredRole('GUEST', 'INSTRUCTOR')).toBe(false);

    expect(hasRequiredRole('STUDENT', 'STUDENT')).toBe(true);
    expect(hasRequiredRole('INSTRUCTOR', 'STUDENT')).toBe(false);
    expect(hasRequiredRole('GUEST', 'STUDENT')).toBe(false);

    expect(hasRequiredRole('GUEST', 'GUEST')).toBe(true);
    expect(hasRequiredRole('STUDENT', 'GUEST')).toBe(false);
    expect(hasRequiredRole('DIVISION_ADMIN', 'GUEST')).toBe(false);

    // SUPER_ADMIN passes every portal guard per ProtectedRoute
    expect(hasRequiredRole('SUPER_ADMIN', 'INSTRUCTOR')).toBe(true);
    expect(hasRequiredRole('SUPER_ADMIN', 'STUDENT')).toBe(true);
    expect(hasRequiredRole('SUPER_ADMIN', 'GUEST')).toBe(true);

    // Unscoped routes (e.g. /dashboard/profile) allow any authenticated role
    expect(hasRequiredRole('GUEST', undefined)).toBe(true);
    expect(hasRequiredRole('STUDENT', undefined)).toBe(true);
    expect(hasRequiredRole('INSTRUCTOR', undefined)).toBe(true);
    expect(hasRequiredRole('DIVISION_ADMIN', undefined)).toBe(true);
  });
});

