import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';

import { getDb } from '@/data/db';
import { createLocalReports } from '@/data/localReports';
import type { LocalReport, ReportFormValues } from '@/domain/report';
import { savePhotoLocally } from '@/lib/photos';
import { requestSync } from '@/sync/syncService';

export const reportKeys = {
  all: ['reports'] as const,
  list: (userId: string) => ['reports', 'list', userId] as const,
  detail: (id: string) => ['reports', 'detail', id] as const,
};

const localReports = async () => createLocalReports(await getDb());

/** The UI always reads from the device database, so it works the same offline. */
export function useReports(userId: string) {
  return useQuery({
    queryKey: reportKeys.list(userId),
    queryFn: async () => (await localReports()).list(userId),
  });
}

export function useReport(id: string) {
  return useQuery({
    queryKey: reportKeys.detail(id),
    queryFn: async () => (await localReports()).getLocal(id),
  });
}

type SaveInput = {
  userId: string;
  /** Undefined when creating. */
  id?: string;
  values: ReportFormValues;
  /** URI from the picker when the user chose a new photo. */
  pickedPhotoUri?: string;
};

/** Saves on the device first, then asks for a sync in the background. */
export function useSaveReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, id, values, pickedPhotoUri }: SaveInput): Promise<string> => {
      const store = await localReports();
      const now = new Date().toISOString();
      const reportId = id ?? Crypto.randomUUID();
      const localPhotoUri = pickedPhotoUri ? await savePhotoLocally(pickedPhotoUri, reportId) : undefined;

      if (id) {
        await store.update(id, values, now, localPhotoUri);
      } else {
        const report: LocalReport = {
          ...values,
          id: reportId,
          userId,
          photoPath: null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          localPhotoUri: localPhotoUri ?? null,
          syncState: 'pending',
          everSynced: false,
          syncAttempts: 0,
          nextAttemptAt: null,
          lastError: null,
        };
        await store.insert(report);
      }
      return reportId;
    },
    onSuccess: async (_id, { userId }) => {
      await queryClient.invalidateQueries({ queryKey: reportKeys.all });
      requestSync(userId)
        .catch(() => undefined) // offline: the row stays pending and is retried later
        .finally(() => queryClient.invalidateQueries({ queryKey: reportKeys.all }));
    },
  });
}

export function useDeleteReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id }: { id: string; userId: string }) => {
      const store = await localReports();
      await store.remove(id, new Date().toISOString());
    },
    onSuccess: async (_data, { userId }) => {
      await queryClient.invalidateQueries({ queryKey: reportKeys.all });
      requestSync(userId)
        .catch(() => undefined)
        .finally(() => queryClient.invalidateQueries({ queryKey: reportKeys.all }));
    },
  });
}
