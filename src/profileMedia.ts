import type { CSSProperties } from 'react';
import { supabase } from './supabase';

export const PROFILE_BUCKET = 'profile-media';
export const MAX_PROFILE_IMAGE_MB = 8;

const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

/** Загружает оригинальный файл (без пережатия) и возвращает публичный URL. */
export async function uploadProfileImage(userId: string, file: File, kind: 'avatar' | 'banner'): Promise<string> {
  const ext = EXT_BY_MIME[file.type] || file.name.split('.').pop()?.toLowerCase() || 'png';
  const path = `${userId}/${kind}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from(PROFILE_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: '31536000', upsert: false });
  if (error) throw error;
  return supabase.storage.from(PROFILE_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Удаляет старый файл, если он лежит в нашем бакете (для data:-ссылок ничего не делает). */
export function removeProfileImage(url: string) {
  const marker = `/${PROFILE_BUCKET}/`;
  const i = url.indexOf(marker);
  if (i === -1) return;
  const path = decodeURIComponent(url.slice(i + marker.length).split('?')[0]);
  supabase.storage.from(PROFILE_BUCKET).remove([path]).catch(() => {});
}

export function bannerStyle(color?: string | null, url?: string | null): CSSProperties {
  const bg = color || '#5865f2';
  if (!url) return { background: bg };
  return {
    backgroundColor: bg,
    backgroundImage: `url("${url}")`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  };
}
