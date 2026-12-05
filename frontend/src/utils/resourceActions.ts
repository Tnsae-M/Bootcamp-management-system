import { resourcesService } from '@/services/index';

export interface ResourceItem {
  id: string;
  title?: string;
  name?: string;
  description?: string | null;
  bootcampId?: string | null;
  sessionId?: string | null;
  externalUrl?: string | null;
  fileUrl?: string | null;
  url?: string | null;
  mimeType?: string | null;
  type?: string | null;
  bootcamp?: { id: string; title?: string; name?: string } | null;
  session?: { id: string; title?: string } | null;
}

export function getResourceExternalHref(res: ResourceItem): string | null {
  if (res.externalUrl) return res.externalUrl;
  if (res.url && res.url !== res.fileUrl) return res.url;
  return null;
}

export async function downloadUploadedResource(res: ResourceItem): Promise<void> {
  const blob = await resourcesService.downloadResource(res.id);
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const rawName = res.fileUrl?.split(/[/\\]/).pop() || res.title || 'resource';
  link.href = objectUrl;
  link.download = rawName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
