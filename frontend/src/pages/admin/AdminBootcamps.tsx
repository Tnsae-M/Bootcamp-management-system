import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Plus,
  Calendar,
  Award,
  Loader2,
  RefreshCw,
  Eye,
  Edit2,
  Trash2,
  ArrowRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppSelector } from '@/app/hooks';
import { filterAdminBootcamps, getDivisionSelectorState } from '@/utils/scope';
import { bootcampsService } from '@/services/bootcamps.service';
import { divisionsService } from '@/services/divisions.service';
import { Bootcamp, Division, BootcampStatus } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/ui/form-field';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

export default function AdminBootcamps() {
  const navigate = useNavigate();
  const { user: currentUser, activeRole } = useAppSelector((state) => state.auth);
  const [bootcamps, setBootcamps] = useState<Bootcamp[]>([]);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [loading, setLoading] = useState(true);

  const { scopedDivisions, lockedDivisionId, isLocked } = getDivisionSelectorState(
    divisions,
    currentUser,
    activeRole
  );

  // Create Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [bootcampForm, setBootcampForm] = useState({
    title: '',
    divisionId: '',
    description: '',
    startDate: '',
    endDate: '',
    maxApplicants: 100,
    attendanceWeight: 30,
    individualTaskWeight: 40,
    groupMilestoneWeight: 20,
    peerReviewWeight: 10,
  });

  // Status Change Modal
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [targetBootcamp, setTargetBootcamp] = useState<Bootcamp | null>(null);
  const [newStatus, setNewStatus] = useState<string>('OPEN');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Edit Modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingBootcamp, setEditingBootcamp] = useState<Bootcamp | null>(null);
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    startDate: '',
    endDate: '',
    maxApplicants: 100,
    attendanceWeight: 30,
    individualTaskWeight: 40,
    groupMilestoneWeight: 20,
    peerReviewWeight: 10,
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Detail Modal
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailBootcamp, setDetailBootcamp] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    loadBootcamps();
  }, [activeRole]);

  const loadBootcamps = async () => {
    setLoading(true);
    try {
      const [bcList, divList] = await Promise.all([
        bootcampsService.getBootcamps({ scope: 'managed' }).catch(() => []),
        divisionsService.getDivisions().catch(() => []),
      ]);
      const scopedBcs = filterAdminBootcamps(bcList, currentUser, activeRole);
      const divState = getDivisionSelectorState(divList, currentUser, activeRole);
      setBootcamps(scopedBcs);
      setDivisions(divList);
      const defaultDivisionId = divState.lockedDivisionId || divState.scopedDivisions[0]?.id || '';
      if (defaultDivisionId) {
        setBootcampForm((prev) => ({
          ...prev,
          divisionId: divState.lockedDivisionId || prev.divisionId || defaultDivisionId,
        }));
      }
    } catch {
      toast.error('Failed to load bootcamps list');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bootcampForm.title.trim()) {
      toast.error('Bootcamp title is required');
      return;
    }
    if (!bootcampForm.divisionId) {
      toast.error('Please assign a division');
      return;
    }

    const totalWeight =
      Number(bootcampForm.attendanceWeight) +
      Number(bootcampForm.individualTaskWeight) +
      Number(bootcampForm.groupMilestoneWeight) +
      Number(bootcampForm.peerReviewWeight);

    if (totalWeight !== 100) {
      toast.error(`Weights must sum to 100% (currently ${totalWeight}%)`);
      return;
    }

    setCreating(true);
    try {
      await bootcampsService.createBootcamp(bootcampForm.divisionId, {
        title: bootcampForm.title.trim(),
        description: bootcampForm.description.trim() || undefined,
        startDate: bootcampForm.startDate || undefined,
        endDate: bootcampForm.endDate || undefined,
        maxApplicants: Number(bootcampForm.maxApplicants) || undefined,
        attendanceWeight: Number(bootcampForm.attendanceWeight),
        individualTaskWeight: Number(bootcampForm.individualTaskWeight),
        groupMilestoneWeight: Number(bootcampForm.groupMilestoneWeight),
        peerReviewWeight: Number(bootcampForm.peerReviewWeight),
      });

      toast.success('Bootcamp created successfully!');
      setCreateModalOpen(false);
      setBootcampForm({
        title: '',
        divisionId: lockedDivisionId || scopedDivisions[0]?.id || '',
        description: '',
        startDate: '',
        endDate: '',
        maxApplicants: 100,
        attendanceWeight: 30,
        individualTaskWeight: 40,
        groupMilestoneWeight: 20,
        peerReviewWeight: 10,
      });
      loadBootcamps();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to create bootcamp');
    } finally {
      setCreating(false);
    }
  };

  const openStatusTransition = (bc: Bootcamp) => {
    setTargetBootcamp(bc);
    setNewStatus(bc.status as string);
    setStatusModalOpen(true);
  };

  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetBootcamp) return;

    setUpdatingStatus(true);
    try {
      await bootcampsService.updateStatus(targetBootcamp.id, newStatus);
      toast.success(`Bootcamp status updated to ${newStatus}`);
      setStatusModalOpen(false);
      loadBootcamps();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to transition status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const toDateInput = (iso?: string) => {
    if (!iso) return '';
    return new Date(iso).toISOString().split('T')[0];
  };

  const openEditModal = (bc: Bootcamp) => {
    setEditingBootcamp(bc);
    setEditForm({
      title: bc.title || bc.name || '',
      description: bc.description || '',
      startDate: toDateInput(bc.startDate),
      endDate: toDateInput(bc.endDate),
      maxApplicants: bc.maxApplicants || 100,
      attendanceWeight: bc.attendanceWeight ?? 30,
      individualTaskWeight: bc.individualTaskWeight ?? 40,
      groupMilestoneWeight: bc.groupMilestoneWeight ?? 20,
      peerReviewWeight: bc.peerReviewWeight ?? 10,
    });
    setEditModalOpen(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBootcamp) return;
    if (!editForm.title.trim()) {
      toast.error('Bootcamp title is required');
      return;
    }

    const canEditWeights = !['ACTIVE', 'COMPLETED', 'ARCHIVED'].includes(
      String(editingBootcamp.status).toUpperCase()
    );

    if (canEditWeights) {
      const totalWeight =
        Number(editForm.attendanceWeight) +
        Number(editForm.individualTaskWeight) +
        Number(editForm.groupMilestoneWeight) +
        Number(editForm.peerReviewWeight);

      if (totalWeight !== 100) {
        toast.error(`Weights must sum to 100% (currently ${totalWeight}%)`);
        return;
      }
    }

    setSavingEdit(true);
    try {
      await bootcampsService.updateBootcamp(editingBootcamp.id, {
        title: editForm.title.trim(),
        description: editForm.description.trim() || null,
        startDate: editForm.startDate || undefined,
        endDate: editForm.endDate || undefined,
        maxApplicants: Number(editForm.maxApplicants) || null,
      });

      if (canEditWeights) {
        await bootcampsService.updateWeights(editingBootcamp.id, {
          attendance: Number(editForm.attendanceWeight),
          individualTask: Number(editForm.individualTaskWeight),
          groupMilestone: Number(editForm.groupMilestoneWeight),
          peerReview: Number(editForm.peerReviewWeight),
        });
      }

      toast.success(`Bootcamp "${editForm.title.trim()}" updated`);
      setEditModalOpen(false);
      loadBootcamps();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update bootcamp');
    } finally {
      setSavingEdit(false);
    }
  };

  const openDetailModal = async (bc: Bootcamp) => {
    setDetailBootcamp(bc);
    setDetailModalOpen(true);
    setLoadingDetail(true);
    try {
      const full = await bootcampsService.getBootcampById(bc.id);
      setDetailBootcamp(full);
    } catch {
      toast.error('Failed to load bootcamp details');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleDeleteBootcamp = async (bc: Bootcamp) => {
    const label = bc.title || bc.name || 'this bootcamp';
    if (!confirm(`Archive or delete "${label}"? Drafts with no activity will be removed; active cohorts will be archived.`)) {
      return;
    }
    try {
      const res: any = await bootcampsService.deleteBootcamp(bc.id);
      toast.success(res?.deleted ? `Bootcamp "${label}" deleted` : `Bootcamp "${label}" archived`);
      loadBootcamps();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to delete/archive bootcamp');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bootcamps & Cohort Lifecycle"
        action={
          <Button size="sm" onClick={() => setCreateModalOpen(true)}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Launch Bootcamp
          </Button>
        }
      />

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-4 space-y-2">
              <Skeleton className="h-6 w-1/3" />
              <Skeleton className="h-4 w-1/4" />
            </Card>
          ))}
        </div>
      ) : bootcamps.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-10 w-10" />}
          title="No Bootcamps Created"
          description="Create your first cohort program to begin admitting students."
          action={{
            label: 'Launch First Bootcamp',
            onClick: () => setCreateModalOpen(true),
          }}
        />
      ) : (
        <div className="space-y-3">
          {bootcamps.map((bc) => (
            <Card
              key={bc.id}
              onClick={() => navigate(`/dashboard/admin/bootcamps/${bc.id}`)}
              className="cursor-pointer transition-colors hover:border-[var(--foreground)]/30"
            >
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base text-[var(--foreground)]">
                      {bc.title || bc.name}
                    </span>
                    <StatusBadge status={bc.status} />
                    {bc.division?.name && (
                      <span className="rounded-md bg-[var(--accent)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-foreground)]">
                        {bc.division.name}
                      </span>
                    )}
                  </div>

                  {bc.description && (
                    <p className="text-xs text-[var(--muted-foreground)] line-clamp-1">
                      {bc.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted-foreground)] pt-1">
                    <div className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>
                        {bc.startDate ? new Date(bc.startDate).toLocaleDateString() : 'TBA'}
                        {' — '}
                        {bc.endDate ? new Date(bc.endDate).toLocaleDateString() : 'TBA'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Award className="h-3.5 w-3.5 text-amber-500" />
                      <span>Weights: {bc.attendanceWeight}% / {bc.individualTaskWeight}% / {bc.groupMilestoneWeight}% / {bc.peerReviewWeight}%</span>
                    </div>
                  </div>
                </div>

                <div
                  className="flex flex-wrap items-center gap-2 self-start sm:self-center"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Button
                    size="sm"
                    className="h-8 text-xs px-3"
                    onClick={() => navigate(`/dashboard/admin/bootcamps/${bc.id}`)}
                  >
                    Manage Cohort
                    <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs px-2"
                    onClick={() => openDetailModal(bc)}
                  >
                    <Eye className="mr-1 h-3.5 w-3.5" />
                    Details
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs px-2"
                    onClick={() => openEditModal(bc)}
                  >
                    <Edit2 className="mr-1 h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => openStatusTransition(bc)}
                  >
                    <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                    Lifecycle: {bc.status}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs px-2 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                    onClick={() => handleDeleteBootcamp(bc)}
                    aria-label={`Archive or delete ${bc.title || bc.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create Bootcamp Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => !creating && setCreateModalOpen(false)}
        title="Launch New Bootcamp Cohort"
        subtitle="Configure division pillar, timelines, and induction evaluation weights"
        size="lg"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Bootcamp Title" required>
              <Input
                placeholder="e.g. Competitive Programming Winter 2026"
                value={bootcampForm.title}
                onChange={(e) => setBootcampForm({ ...bootcampForm, title: e.target.value })}
                disabled={creating}
              />
            </FormField>

            <FormField
              label="Division Track"
              required
              hint={isLocked ? 'Locked to your assigned division' : undefined}
            >
              <select
                value={lockedDivisionId || bootcampForm.divisionId}
                onChange={(e) => setBootcampForm({ ...bootcampForm, divisionId: e.target.value })}
                disabled={creating || isLocked}
                className="w-full rounded-md border border-[var(--input)] bg-[var(--background)] p-2 text-sm text-[var(--foreground)] disabled:opacity-70"
              >
                {scopedDivisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField label="Bootcamp Description / Curriculum Overview">
            <Textarea
              rows={2}
              placeholder="Core focus, topics covered, target skill outcomes..."
              value={bootcampForm.description}
              onChange={(e) => setBootcampForm({ ...bootcampForm, description: e.target.value })}
              disabled={creating}
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="Start Date">
              <Input
                type="date"
                value={bootcampForm.startDate}
                onChange={(e) => setBootcampForm({ ...bootcampForm, startDate: e.target.value })}
                disabled={creating}
              />
            </FormField>
            <FormField label="End Date">
              <Input
                type="date"
                value={bootcampForm.endDate}
                onChange={(e) => setBootcampForm({ ...bootcampForm, endDate: e.target.value })}
                disabled={creating}
              />
            </FormField>
            <FormField label="Target Capacity">
              <Input
                type="number"
                min={10}
                max={500}
                value={bootcampForm.maxApplicants}
                onChange={(e) => setBootcampForm({ ...bootcampForm, maxApplicants: Number(e.target.value) })}
                disabled={creating}
              />
            </FormField>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)] mb-2">
              Induction Signal Allocation (Must sum to 100%)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <FormField label="Attendance (%)">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={bootcampForm.attendanceWeight}
                  onChange={(e) => setBootcampForm({ ...bootcampForm, attendanceWeight: Number(e.target.value) })}
                  disabled={creating}
                />
              </FormField>
              <FormField label="Tasks (%)">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={bootcampForm.individualTaskWeight}
                  onChange={(e) => setBootcampForm({ ...bootcampForm, individualTaskWeight: Number(e.target.value) })}
                  disabled={creating}
                />
              </FormField>
              <FormField label="Milestones (%)">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={bootcampForm.groupMilestoneWeight}
                  onChange={(e) => setBootcampForm({ ...bootcampForm, groupMilestoneWeight: Number(e.target.value) })}
                  disabled={creating}
                />
              </FormField>
              <FormField label="Peer Review (%)">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={bootcampForm.peerReviewWeight}
                  onChange={(e) => setBootcampForm({ ...bootcampForm, peerReviewWeight: Number(e.target.value) })}
                  disabled={creating}
                />
              </FormField>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : 'Create Bootcamp'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Status Transition Modal */}
      <Modal
        isOpen={statusModalOpen}
        onClose={() => setStatusModalOpen(false)}
        title={`Lifecycle Transition: ${targetBootcamp?.title || targetBootcamp?.name}`}
        subtitle="Advance the cohort phase according to the canonical lifecycle"
        size="md"
      >
        <form onSubmit={handleStatusSubmit} className="space-y-4">
          <FormField label="New Bootcamp Status" required>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value)}
              className="w-full rounded-md border border-[var(--input)] bg-[var(--background)] p-2 text-sm text-[var(--foreground)]"
            >
              <option value="DRAFT">DRAFT (Authoring & preparation)</option>
              <option value="OPEN">OPEN (Accepting student applications)</option>
              <option value="SCREENING">SCREENING (Evaluating applicants)</option>
              <option value="ACTIVE">ACTIVE (Lectures & submissions in progress)</option>
              <option value="COMPLETED">COMPLETED (Inductions computed & finalized)</option>
              <option value="ARCHIVED">ARCHIVED (Historical record)</option>
            </select>
          </FormField>

          <p className="text-xs text-[var(--muted-foreground)] leading-relaxed">
            Transitioning to <strong>OPEN</strong> allows guests to apply. Transitioning to{' '}
            <strong>ACTIVE</strong> begins session attendance and task submissions.
          </p>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setStatusModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={updatingStatus}>
              {updatingStatus ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : 'Update Lifecycle Phase'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Bootcamp Modal */}
      <Modal
        isOpen={editModalOpen}
        onClose={() => !savingEdit && setEditModalOpen(false)}
        title={`Edit Bootcamp: ${editingBootcamp?.title || editingBootcamp?.name}`}
        subtitle="Update cohort details, dates, capacity, and pre-active scoring weights"
        size="lg"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <FormField label="Bootcamp Title" required>
            <Input
              value={editForm.title}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
              disabled={savingEdit}
            />
          </FormField>

          <FormField label="Description">
            <Textarea
              rows={2}
              value={editForm.description}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
              disabled={savingEdit}
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="Start Date">
              <Input
                type="date"
                value={editForm.startDate}
                onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })}
                disabled={savingEdit}
              />
            </FormField>
            <FormField label="End Date">
              <Input
                type="date"
                value={editForm.endDate}
                onChange={(e) => setEditForm({ ...editForm, endDate: e.target.value })}
                disabled={savingEdit}
              />
            </FormField>
            <FormField label="Target Capacity">
              <Input
                type="number"
                min={1}
                max={1000}
                value={editForm.maxApplicants}
                onChange={(e) => setEditForm({ ...editForm, maxApplicants: Number(e.target.value) })}
                disabled={savingEdit}
              />
            </FormField>
          </div>

          {!['ACTIVE', 'COMPLETED', 'ARCHIVED'].includes(
            String(editingBootcamp?.status || '').toUpperCase()
          ) && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)] mb-2">
                Induction Signal Allocation (Must sum to 100%)
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <FormField label="Attendance (%)">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={editForm.attendanceWeight}
                    onChange={(e) => setEditForm({ ...editForm, attendanceWeight: Number(e.target.value) })}
                    disabled={savingEdit}
                  />
                </FormField>
                <FormField label="Tasks (%)">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={editForm.individualTaskWeight}
                    onChange={(e) => setEditForm({ ...editForm, individualTaskWeight: Number(e.target.value) })}
                    disabled={savingEdit}
                  />
                </FormField>
                <FormField label="Milestones (%)">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={editForm.groupMilestoneWeight}
                    onChange={(e) => setEditForm({ ...editForm, groupMilestoneWeight: Number(e.target.value) })}
                    disabled={savingEdit}
                  />
                </FormField>
                <FormField label="Peer Review (%)">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={editForm.peerReviewWeight}
                    onChange={(e) => setEditForm({ ...editForm, peerReviewWeight: Number(e.target.value) })}
                    disabled={savingEdit}
                  />
                </FormField>
              </div>
            </div>
          )}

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

      {/* Bootcamp Details Modal */}
      <Modal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title={detailBootcamp?.title || detailBootcamp?.name || 'Bootcamp Details'}
        subtitle={detailBootcamp?.division?.name || 'Cohort Overview'}
        size="md"
      >
        <div className="space-y-4 text-xs">
          <div className="flex items-center gap-2">
            <StatusBadge status={detailBootcamp?.status || 'DRAFT'} />
            {detailBootcamp?.maxApplicants && (
              <span className="text-[var(--muted-foreground)]">
                Capacity: {detailBootcamp.maxApplicants}
              </span>
            )}
          </div>

          <p className="text-[var(--muted-foreground)] leading-relaxed">
            {detailBootcamp?.description || 'No description provided.'}
          </p>

          {loadingDetail ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 rounded-lg border border-[var(--border)] p-3 bg-[var(--muted)]/30">
              <div>
                <p className="text-[var(--muted-foreground)]">Enrollments</p>
                <p className="text-base font-bold text-[var(--foreground)]">
                  {detailBootcamp?._count?.enrollments ?? 0}
                </p>
              </div>
              <div>
                <p className="text-[var(--muted-foreground)]">Sessions</p>
                <p className="text-base font-bold text-[var(--foreground)]">
                  {detailBootcamp?.sessions?.length ?? detailBootcamp?._count?.sessions ?? 0}
                </p>
              </div>
              <div>
                <p className="text-[var(--muted-foreground)]">Tasks</p>
                <p className="text-base font-bold text-[var(--foreground)]">
                  {detailBootcamp?.tasks?.length ?? detailBootcamp?._count?.tasks ?? 0}
                </p>
              </div>
            </div>
          )}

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
