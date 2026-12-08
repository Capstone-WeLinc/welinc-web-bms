// Suite spec 0021, AC-1 and AC-2: your own photo.

/** The photo's full address, only for the one form welinc-auth stores (`/uploads/...`). */
export function photoUrl(picture: string | null): string | null {
  return picture?.startsWith('/uploads/') ? `${import.meta.env.VITE_API_BASE_URL}${picture}` : null;
}

export const PHOTO_ACCEPT = 'image/png,image/jpeg,image/gif,image/webp';
export const PHOTO_SIDE = 512;
export const NOT_A_PHOTO = 'That file isn’t a photo we can open.';

/** The largest centred square of a photo. */
export function centreSquare(width: number, height: number) {
  const side = Math.min(width, height);
  return { x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), side };
}

/**
 * The centred square as a small JPEG, turned upright. Redrawing also drops the photo's hidden data
 * (where it was taken). Rejects when the browser can't read the file.
 */
export async function squarePhoto(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { x, y, side } = centreSquare(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PHOTO_SIDE;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No canvas');
    // JPEG has no transparency
    context.fillStyle = 'white';
    context.fillRect(0, 0, PHOTO_SIDE, PHOTO_SIDE);
    context.drawImage(bitmap, x, y, side, side, 0, 0, PHOTO_SIDE, PHOTO_SIDE);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob) throw new Error('No image');
    return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
  } finally {
    bitmap.close();
  }
}
