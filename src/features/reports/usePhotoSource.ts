import { useQuery } from '@tanstack/react-query';

import { getPhotoUrl } from '@/data/remoteReports';
import type { LocalReport } from '@/domain/report';
import { localPhotoExists } from '@/lib/photos';

/** Prefers the copy on the device; falls back to a signed URL of the private bucket. */
export function usePhotoSource(report: LocalReport | null | undefined): string | null {
  const local = report?.localPhotoUri && localPhotoExists(report.localPhotoUri) ? report.localPhotoUri : null;
  const path = !local ? (report?.photoPath ?? null) : null;
  const signed = useQuery({
    queryKey: ['photo-url', path],
    queryFn: () => getPhotoUrl(path as string),
    enabled: !!path,
    staleTime: 50 * 60_000, // the signed URL lives for 60 minutes
  });
  return local ?? signed.data ?? null;
}
