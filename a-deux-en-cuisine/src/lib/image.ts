import { getSupabase } from './supabase';

export const WINE_PHOTO_BUCKET = 'wine-photos';

/** Réduit une photo (≈1600 px max, JPEG) avant l'envoi, pour économiser le stockage gratuit */
export async function resizeImage(file: File, maxSize = 1600, quality = 0.8): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image illisible'));
      el.src = url;
    });
    const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image illisible');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) throw new Error('Image illisible');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Envoie la photo dans Supabase Storage et renvoie son adresse publique.
 * L'adresse contient un identifiant aléatoire : impossible à deviner, mais visible par qui a le lien.
 */
export async function uploadWinePhoto(file: File, folder: 'etiquettes' | 'degustations'): Promise<string> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase non configuré');
  if (!navigator.onLine) throw new Error('Pas de connexion : la photo ne peut pas être envoyée');
  const blob = await resizeImage(file);
  const path = `${folder}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(WINE_PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error(error.message || "Envoi de la photo impossible");
  return supabase.storage.from(WINE_PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}
