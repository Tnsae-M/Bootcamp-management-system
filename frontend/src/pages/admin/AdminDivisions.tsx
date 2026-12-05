import React, { useEffect, useState } from 'react';
import {
  Layers,
  Plus,
  Loader2,
  CheckCircle2,
  Eye,
  Edit2,
  Trash2,
  BookOpen,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppSelector } from '@/app/hooks';
import { getAdminDivisionIds } from '@/utils/scope';
import { divisionsService } from '@/services/divisions.service';
import { Division, Bootcamp } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/ui/form-field';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

interface DivisionWithDetails extends Division {
  _count?: { bootcamps?: number };
  bootcamps?: Bootcamp[];
}

export default function AdminDivisions() {
  const { user: currentUser, activeRole } = useAppSelector((state) => state.auth);
  const isSuperAdminActive = getAdminDivisionIds(currentUser, activeRole) === null;

  const [divisions, setDivisions] = useState<DivisionWithDetails[]>([]);
  const [loading, setLoading] = useState(true);

  // Create Division Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');

  // Edit Division Modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingDivision, setEditingDivision] = useState<DivisionWithDetails | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Detail Modal
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailDivision, setDetailDivision] = useState<DivisionWithDetails | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    loadDivisions();
  }, []);

  const loadDivisions = async () => {
    setLoading(true);
    try {
      const data = await divisionsService.getDivisions();
      setDivisions(data);
    } catch {
      toast.error('Failed to load divisions');
    } finally {
      setLoading(false);
    }
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slug) {
      setSlug(
        val
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')
      );
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug.trim()) {
      toast.error('Division name and slug are required');
      return;
    }

    setCreating(true);
    try {
      await divisionsService.createDivision({
        name: name.trim(),
        slug: slug.trim(),
        description: description.trim() || undefined,
      });

      toast.success(`Division "${name}" created successfully!`);
      setCreateModalOpen(false);
      setName('');
      setSlug('');
      setDescription('');
      loadDivisions();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to create division');
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (div: DivisionWithDetails) => {
    setEditingDivision(div);
    setEditName(div.name);
    setEditDescription(div.description || '');
    setEditModalOpen(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDivision) return;
    if (!editName.trim()) {
      toast.error('Division name is required');
      return;
    }

    setSavingEdit(true);
    try {
      await divisionsService.updateDivision(editingDivision.id, {
        name: editName.trim(),
        description: editDescription.trim(),
      });
      toast.success(`Division "${editName.trim()}" updated`);
      setEditModalOpen(false);
      loadDivisions();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update division');
    } finally {
      setSavingEdit(false);
    }
  };

  const openDetailModal = async (div: DivisionWithDetails) => {
    setDetailDivision(div);
    setDetailModalOpen(true);
    setLoadingDetail(true);
    try {
      const full = await divisionsService.getDivisionById(div.id);
      setDetailDivision(full);
    } catch {
      toast.error('Failed to load division details');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleArchiveDivision = async (div: DivisionWithDetails) => {
    if (!confirm(`Archive division "${div.name}"? It will be hidden from active listings.`)) return;
    try {
      await divisionsService.deleteDivision(div.id);
      toast.success(`Division "${div.name}" archived`);
      loadDivisions();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to archive division');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Specialization Divisions"
        action={
          isSuperAdminActive ? (
            <Button size="sm" onClick={() => setCreateModalOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add Division
            </Button>
          ) : undefined
        }
      />

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-4 space-y-3">
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-12 w-full" />
            </Card>
          ))}
        </div>
      ) : divisions.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-10 w-10" />}
          title="No Divisions Configured"
          description="Create your initial CSEC-ASTU division tracks (e.g. Competitive Programming, Development)."
          action={
            isSuperAdminActive
              ? {
                  label: 'Create First Division',
                  onClick: () => setCreateModalOpen(true),
                }
              : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {divisions.map((div) => (
            <Card key={div.id} className="flex flex-col justify-between">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)]">
                    <Layers className="h-5 w-5" />
                  </div>
                  <span className="rounded-md bg-[var(--muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--muted-foreground)]">
                    {div._count?.bootcamps !== undefined
                      ? `${div._count.bootcamps} cohort${div._count.bootcamps === 1 ? '' : 's'}`
                      : 'ACTIVE'}
                  </span>
                </div>
                <CardTitle className="text-lg font-bold mt-2">{div.name}</CardTitle>
                <CardDescription className="text-xs text-[var(--muted-foreground)]">
                  Identifier: <code className="font-mono">{div.slug}</code>
                </CardDescription>
              </CardHeader>

              <CardContent className="pt-2 text-xs space-y-2">
                <p className="text-[var(--muted-foreground)] line-clamp-2">
                  {div.description || 'Specialized engineering curriculum track operated by division leads and mentors.'}
                </p>
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)] pt-2 border-t border-[var(--border)]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
                  <span>Division Scope & RBAC Protected</span>
                </div>
              </CardContent>

              <CardFooter className="pt-2 border-t border-[var(--border)] flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs px-2"
                  onClick={() => openDetailModal(div)}
                >
                  <Eye className="mr-1 h-3.5 w-3.5" />
                  Details
                </Button>
                {isSuperAdminActive && (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs px-2"
                      onClick={() => openEditModal(div)}
                    >
                      <Edit2 className="mr-1 h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs px-2 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                      onClick={() => handleArchiveDivision(div)}
                      aria-label={`Archive ${div.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </>
                )}
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Create Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Create New Division"
        subtitle="Establish a new specialization track for CSEC-ASTU"
        size="md"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <FormField label="Division Name" required>
            <Input
              placeholder="e.g. Cybersecurity & Defense"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              disabled={creating}
            />
          </FormField>

          <FormField label="URL Slug / Identifier" required hint="Alphanumeric lowercase identifier with dashes">
            <Input
              placeholder="cybersecurity-defense"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              disabled={creating}
            />
          </FormField>

          <FormField label="Division Overview / Charter">
            <Textarea
              rows={3}
              placeholder="Goals, target competencies, and curriculum focus of this division..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={creating}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : 'Create Division'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Division Modal */}
      <Modal
        isOpen={editModalOpen}
        onClose={() => !savingEdit && setEditModalOpen(false)}
        title={`Edit Division: ${editingDivision?.name}`}
        subtitle="Update division display name and charter description"
        size="md"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <FormField label="Division Name" required>
            <Input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              disabled={savingEdit}
            />
          </FormField>

          <FormField label="Division Overview / Charter">
            <Textarea
              rows={3}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              disabled={savingEdit}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingEdit}>
              {savingEdit ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Division Details Modal */}
      <Modal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title={detailDivision?.name || 'Division Details'}
        subtitle={`Slug: ${detailDivision?.slug || ''}`}
        size="md"
      >
        <div className="space-y-4 text-xs">
          <p className="text-[var(--muted-foreground)] leading-relaxed">
            {detailDivision?.description || 'No description provided.'}
          </p>

          <div className="space-y-2">
            <p className="font-semibold uppercase tracking-wider text-[var(--muted-foreground)] flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5" />
              Cohorts in this Division
            </p>
            {loadingDetail ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : !detailDivision?.bootcamps || detailDivision.bootcamps.length === 0 ? (
              <p className="text-[var(--muted-foreground)] italic">No cohorts launched yet.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {detailDivision.bootcamps.map((bc) => (
                  <div
                    key={bc.id}
                    className="flex items-center justify-between rounded-lg border border-[var(--border)] p-2.5"
                  >
                    <span className="font-semibold text-[var(--foreground)]">{bc.title}</span>
                    <StatusBadge status={bc.status} className="text-[10px]" />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <Button variant="outline" size="sm" onClick={() => setDetailModalOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
