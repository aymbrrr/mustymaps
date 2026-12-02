/**
 * Resolves paths in the spot-photos storage bucket to absolute URLs.
 *
 * Seed photos live at seed/<spot id>/<n>.jpg. Adding one is an upload plus the
 * slug in SEEDED_SPOTS below — see SETUP.md.
 */
import { supabase } from '../lib/supabase';

export const SPOT_PHOTO_BUCKET = 'spot-photos';

/** 'seed/klib/1.jpg' -> 'https://<ref>.supabase.co/storage/v1/object/public/spot-photos/seed/klib/1.jpg' */
export function spotPhotoUrl(path: string): string {
  return supabase.storage.from(SPOT_PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/**
 * Spot slugs that have a photo uploaded at seed/<slug>/1.jpg. Add a slug after
 * uploading; listed explicitly so spots without one never issue a request that
 * can only 404.
 */
const SEEDED_SPOTS = new Set<string>([]);

export function seedPhotos(spotId: string): string[] {
  return SEEDED_SPOTS.has(spotId) ? [spotPhotoUrl(`seed/${spotId}/1.jpg`)] : [];
}
