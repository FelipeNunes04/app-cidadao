import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const MAX_SIDE = 1280;

function photosDir(): Directory {
  return new Directory(Paths.document, 'report-photos');
}

/**
 * Re-encodes the picked photo as a compressed JPEG and keeps it in the app's
 * document directory until it is uploaded.
 * - Downsampled while decoding (never upscaled): smaller uploads on mobile data and
 *   low peak memory with 48 MP camera photos.
 * - The re-encoded file carries no EXIF (GPS, device, date). Verified on iOS 27:
 *   a photo with GPS/Make/Model/DateTimeOriginal came out with none of them.
 */
export async function savePhotoLocally(pickedUri: string, reportId: string): Promise<string> {
  const image = await ImageManipulator.manipulate(pickedUri, { maxWidth: MAX_SIDE, maxHeight: MAX_SIDE }).renderAsync();
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 });

  const dir = photosDir();
  if (!dir.exists) dir.create({ intermediates: true });
  // Unique name per version, so a replaced photo is never served from a cache.
  const dest = new File(dir, `${reportId}-${Date.now()}.jpg`);
  const source = new File(result.uri);
  await source.copy(dest);
  if (source.exists) source.delete();
  return dest.uri;
}

export function localPhotoExists(uri: string | null): boolean {
  if (!uri) return false;
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

export function deleteLocalPhoto(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // A missing file is not an error here.
  }
}

/** Logout: remove every photo kept on the device. */
export function wipeLocalPhotos(): void {
  try {
    const dir = photosDir();
    if (dir.exists) dir.delete();
  } catch {
    // ignore
  }
}

export function fileName(uri: string): string {
  return uri.split('/').pop() ?? `${Date.now()}.jpg`;
}
