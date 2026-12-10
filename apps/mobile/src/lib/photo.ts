import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { IMAGE_JPEG_QUALITY, IMAGE_MAX_EDGE } from '@broomup/shared';

/**
 * Resize to 1280 px long edge, JPEG 0.7, then copy into the app's document directory so the
 * offline queue still has the file after the OS clears the camera cache.
 */
export async function compressAndPersist(uri: string, width?: number, height?: number): Promise<string> {
  const landscape = (width ?? 0) >= (height ?? 0);
  const resize = landscape ? { width: Math.min(IMAGE_MAX_EDGE, width || IMAGE_MAX_EDGE) } : { height: Math.min(IMAGE_MAX_EDGE, height || IMAGE_MAX_EDGE) };
  const ctx = ImageManipulator.manipulate(uri).resize(resize);
  const image = await ctx.renderAsync();
  const out = await image.saveAsync({ compress: IMAGE_JPEG_QUALITY, format: SaveFormat.JPEG });
  const dir = `${FileSystem.documentDirectory}pending/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
  const dest = `${dir}${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  await FileSystem.copyAsync({ from: out.uri, to: dest });
  return dest;
}

export async function photoExists(uri: string): Promise<boolean> {
  try { return (await FileSystem.getInfoAsync(uri)).exists; } catch { return false; }
}

export async function deletePhoto(uri: string): Promise<void> {
  await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
}

/** Bytes for upload: React Native fetch(file://) -> arrayBuffer works with supabase-js storage. */
export async function readBytes(uri: string): Promise<ArrayBuffer> {
  const res = await fetch(uri);
  return await res.arrayBuffer();
}
