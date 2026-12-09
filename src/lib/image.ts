// Browser-side image compression for chart screenshots. A full-screen PNG
// screenshot (often 1-4 MB) becomes a ~100-400 KB WebP that stays sharp enough
// to read candles and labels, plus a small thumbnail for lists.

export type CompressedImage = { full: Blob; thumb: Blob; width: number; height: number };

const FULL_MAX_SIDE = 1920;
const THUMB_MAX_SIDE = 480;
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This file could not be read as an image."));
    };
    img.src = url;
  });
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

async function encode(img: HTMLImageElement, maxSide: number, quality: number) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image processing is not available in this browser.");
  ctx.fillStyle = "#ffffff"; // JPEG fallback has no transparency
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, width, height);

  // WebP is smallest; some Safari versions cannot encode it and silently return PNG.
  let blob = await toBlob(canvas, "image/webp", quality);
  if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", quality);
  if (!blob) throw new Error("Could not compress this image.");
  return { blob, width, height };
}

export async function compressImage(file: Blob): Promise<CompressedImage> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
  const img = await loadImage(file);

  let full = await encode(img, FULL_MAX_SIDE, 0.85);
  if (full.blob.size > MAX_UPLOAD_BYTES) full = await encode(img, 1600, 0.72);
  if (full.blob.size > MAX_UPLOAD_BYTES) full = await encode(img, 1280, 0.6);
  if (full.blob.size > MAX_UPLOAD_BYTES) throw new Error("This image is too large even after compression.");

  const thumb = await encode(img, THUMB_MAX_SIDE, 0.7);
  return { full: full.blob, thumb: thumb.blob, width: full.width, height: full.height };
}
