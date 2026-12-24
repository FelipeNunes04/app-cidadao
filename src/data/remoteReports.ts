import { File } from 'expo-file-system';

import type { Category, Status } from '@/domain/report';
import { fileName } from '@/lib/photos';
import { PHOTO_BUCKET, supabase } from '@/lib/supabase';
import type { RemoteChange, SyncRemote } from '@/sync/syncEngine';

type RemoteRow = {
  id: string;
  user_id: string;
  category: string;
  description: string;
  latitude: number;
  longitude: number;
  address_text: string | null;
  photo_path: string | null;
  status: string;
  protocol_number: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  server_updated_at: string;
};

/** Postgres returns "+00:00" offsets and microseconds; the app compares ISO strings. */
const iso = (value: string) => new Date(value).toISOString();
const isoOrNull = (value: string | null) => (value ? iso(value) : null);

// Rows committed in a slightly different order than their server time are not missed:
// each pull re-reads a small window before the cursor (applying a row twice is harmless).
const CURSOR_OVERLAP_MS = 30_000;
const PAGE_SIZE = 500;

function fromRemote(r: RemoteRow): RemoteChange {
  return {
    serverUpdatedAt: iso(r.server_updated_at),
    report: {
      id: r.id,
      userId: r.user_id,
      category: r.category as Category,
      description: r.description,
      latitude: r.latitude,
      longitude: r.longitude,
      addressText: r.address_text,
      photoPath: r.photo_path,
      status: r.status as Status,
      protocolNumber: r.protocol_number,
      createdAt: iso(r.created_at),
      updatedAt: iso(r.updated_at),
      deletedAt: isoOrNull(r.deleted_at),
    },
  };
}

export const supabaseRemote: SyncRemote = {
  async uploadPhoto(userId, _reportId, localUri) {
    const path = `${userId}/${fileName(localUri)}`;
    const bytes = await new File(localUri).arrayBuffer();
    const { error } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
    if (error) throw error;
    return path;
  },

  async deletePhoto(path) {
    const { error } = await supabase.storage.from(PHOTO_BUCKET).remove([path]);
    if (error) throw error;
  },

  async upsert(report) {
    const { error } = await supabase.from('reports').upsert({
      id: report.id,
      user_id: report.userId,
      category: report.category,
      description: report.description,
      latitude: report.latitude,
      longitude: report.longitude,
      address_text: report.addressText,
      photo_path: report.photoPath,
      status: report.status,
      protocol_number: report.protocolNumber,
      created_at: report.createdAt,
      updated_at: report.updatedAt,
      deleted_at: report.deletedAt,
    });
    if (error) throw error;
  },

  async fetchChangesSince(cursor) {
    let query = supabase.from('reports').select('*').order('server_updated_at').limit(PAGE_SIZE);
    if (cursor) {
      query = query.gt('server_updated_at', new Date(new Date(cursor).getTime() - CURSOR_OVERLAP_MS).toISOString());
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data as RemoteRow[]).map(fromRemote);
  },
};

/** Short-lived signed URL for a photo in the private bucket. */
export async function getPhotoUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrl(path, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}
