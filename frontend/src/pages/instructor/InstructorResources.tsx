import React, { useEffect, useState } from 'react';
import {
  Library,
  Plus,
  FileText,
  ExternalLink,
  Download,
  Loader2,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppSelector } from '@/app/hooks';
import { filterInstructorBootcamps } from '@/utils/scope';
import {
  ResourceItem,
  getResourceExternalHref,
  downloadUploadedResource,
} from '@/utils/resourceActions';
import { resourcesService } from '@/services/index';
import { bootcampsService } from '@/services/bootcamps.service';
import { sessionsService } from '@/services/sessions.service';
import { Bootcamp, Session } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/ui/form-field';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

export default function InstructorResources() {
  const user = useAppSelector((s) => s.auth.user);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [bootcamps, setBootcamps] = useState<Bootcamp[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [filterBootcampId, setFilterBootcampId] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Upload/Create Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selectedBootcampId, setSelectedBootcampId] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [url, setUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const [resList, bcList, sessList] = await Promise.all([
        resourcesService.getResources(),
        bootcampsService.getBootcamps().catch(() => []),
        sessionsService.getSessions().catch(() => []),
      ]);
      const assignedBootcamps = filterInstructorBootcamps(bcList, user);
      setResources(resList);
      setBootcamps(assignedBootcamps);
      setSessions(sessList);
      if (assignedBootcamps.length > 0 && !selectedBootcampId) {
        setSelectedBootcampId(assignedBootcamps[0].id);
      }
    } catch {
      toast.error('Failed to load resources');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setUrl('');
    setSelectedSessionId('');
    setSelectedFile(null);
    setFileInputKey((k) => k + 1);
    if (bootcamps.length > 0) {
      setSelectedBootcampId(bootcamps[0].id);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBootcampId) {
      toast.error('Please select a target bootcamp');
      return;
    }
    if (!title.trim()) {
      toast.error('Resource title is required');
      return;
    }
    if (!url.trim() && !selectedFile) {
      toast.error('Please provide an external URL or upload a file');
      return;
    }

    setCreating(true);
    try {
      const formData = new FormData();
      formData.append('bootcampId', selectedBootcampId);
      if (selectedSessionId) {
        formData.append('sessionId', selectedSessionId);
      }
      formData.append('title', title.trim());
      if (description.trim()) {
        formData.append('description', description.trim());
      }
      if (url.trim()) {
        formData.append('externalUrl', url.trim());
      }
      if (selectedFile) {
        formData.append('file', selectedFile);
      }

      await resourcesService.uploadResource(formData, selectedSessionId || undefined);
      toast.success('Resource published to cohort repository!');
      setCreateModalOpen(false);
      resetForm();
      loadInitialData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to publish resource');
    } finally {
      setCreating(false);
    }
  };

  const handleDownload = async (res: ResourceItem) => {
    try {
      await downloadUploadedResource(res);
    } catch {
      toast.error('Failed to download resource file');
    }
  };

  const modalSessions = sessions.filter((s) => s.bootcampId === selectedBootcampId);

  const filtered = resources.filter((r) => {
    const matchesBootcamp =
      filterBootcampId === 'ALL' || r.bootcampId === filterBootcampId;
    const matchesQuery = (r.title || r.name || '')
      .toLowerCase()
      .includes(searchQuery.toLowerCase());
    return matchesBootcamp && matchesQuery;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Learning Resources Library"
        description="Publish curriculum slides, lab starter repositories, and documentation"
        action={
          <Button size="sm" onClick={() => setCreateModalOpen(true)}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Publish Resource
          </Button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--muted-foreground)]" />
          <Input
            placeholder="Filter resources..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        {bootcamps.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--muted-foreground)]">
              Bootcamp:
            </span>
            <select
              value={filterBootcampId}
              onChange={(e) => setFilterBootcampId(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--foreground)]"
            >
              <option value="ALL">All Assigned Bootcamps</option>
              {bootcamps.map((bc) => (
                <option key={bc.id} value={bc.id}>
                  {bc.title || bc.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="p-4 space-y-3">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-8 w-24" />
            </Card>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Library className="h-10 w-10" />}
          title="No Resources Published"
          description="Upload slides, starter repositories, or cheat sheets for your students."
          action={{
            label: 'Publish First Resource',
            onClick: () => setCreateModalOpen(true),
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((res) => {
            const externalHref = getResourceExternalHref(res);
            return (
              <Card key={res.id} className="flex flex-col justify-between border-[var(--border)] shadow-xs">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)]">
                      <FileText className="h-5 w-5" />
                    </div>
                    <span className="text-[11px] font-semibold uppercase text-[var(--muted-foreground)] text-right">
                      {res.bootcamp?.title || res.type || (res.fileUrl ? 'FILE' : 'LINK')}
                    </span>
                  </div>
                  <CardTitle className="text-base font-bold mt-2">{res.title || res.name}</CardTitle>
                  {res.session?.title && (
                    <p className="text-[11px] text-[var(--muted-foreground)]">
                      Session: {res.session.title}
                    </p>
                  )}
                  {res.description && (
                    <CardDescription className="text-xs text-[var(--muted-foreground)] line-clamp-2">
                      {res.description}
                    </CardDescription>
                  )}
                </CardHeader>

                <CardContent className="pt-2 border-t border-[var(--border)] flex justify-end gap-2">
                  {res.fileUrl && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-xs"
                      onClick={() => handleDownload(res)}
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Download
                    </Button>
                  )}
                  {externalHref && (
                    <Button asChild variant="outline" size="sm" className="text-xs">
                      <a href={externalHref} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                        View Link
                      </a>
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => !creating && setCreateModalOpen(false)}
        title="Publish Learning Resource"
        subtitle="Add materials accessible to enrolled cohort students"
        size="md"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <FormField label="Target Bootcamp" required>
            <select
              value={selectedBootcampId}
              onChange={(e) => {
                setSelectedBootcampId(e.target.value);
                setSelectedSessionId('');
              }}
              required
              disabled={creating}
              className="w-full rounded-md border border-[var(--input)] bg-[var(--background)] p-2 text-sm text-[var(--foreground)]"
            >
              <option value="">Select a Bootcamp...</option>
              {bootcamps.map((bc) => (
                <option key={bc.id} value={bc.id}>
                  {bc.title || bc.name}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Session (Optional)" hint="Attach to a specific session or leave general for the bootcamp">
            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              disabled={creating || !selectedBootcampId}
              className="w-full rounded-md border border-[var(--input)] bg-[var(--background)] p-2 text-sm text-[var(--foreground)]"
            >
              <option value="">General Bootcamp Resource (All Sessions)</option>
              {modalSessions.map((sess) => (
                <option key={sess.id} value={sess.id}>
                  {sess.title}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Resource Title" required>
            <Input
              placeholder="e.g. Week 2 Lecture Slides: Pointers & Memory Layout"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              disabled={creating}
            />
          </FormField>

          <FormField
            label="External URL / Repo Link"
            hint="Provide an external link, upload a file below, or both"
          >
            <Input
              placeholder="https://github.com/csec-astu/lab-starter or Google Drive link"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={creating}
            />
          </FormField>

          <FormField label="Upload File (Optional)" hint="PDF, slides, archive, or starter code">
            <Input
              key={fileInputKey}
              type="file"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              disabled={creating}
            />
          </FormField>

          <FormField label="Description (Optional)">
            <Textarea
              rows={2}
              placeholder="Brief summary of what this resource covers..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={creating}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateModalOpen(false)}
              disabled={creating}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : 'Publish Resource'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
