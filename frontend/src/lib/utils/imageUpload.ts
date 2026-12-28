export interface ValidatedCompressedImage {
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_INPUT_BYTES = 5 * 1024 * 1024; // 5 MB upload ceiling
const MAX_DIMENSION = 1280;

/**
 * Validates file type, byte size, and image dimensions, then compresses on-device
 * to keep Supabase free-tier / localStorage usage compact.
 */
export async function validateAndCompressImage(file: File): Promise<ValidatedCompressedImage> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('Unsupported file format. Please upload a JPEG, PNG, or WebP image.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Image exceeds the 5 MB limit. Choose a smaller photo.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });

    if (img.naturalWidth < 120 || img.naturalHeight < 120) {
      throw new Error('Image dimensions are too small (minimum 120×120px).');
    }

    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.round(img.naturalWidth * scale);
    const height = Math.round(img.naturalHeight * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas image compression unavailable.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    const approxBytes = Math.round((dataUrl.length * 3) / 4);

    return {
      dataUrl,
      width,
      height,
      sizeBytes: approxBytes,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
