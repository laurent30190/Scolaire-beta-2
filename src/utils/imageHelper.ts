import type { MessageAttachment } from '../types';

export function compressImageToDataUrl(
  file: File,
  maxDimension = 1100,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Impossible de lire l'image."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format image non reconnu.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Erreur de traitement image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function fileToMessageAttachment(file: File): Promise<MessageAttachment> {
  if (file.type.startsWith('image/')) {
    const dataUrl = await compressImageToDataUrl(file, 1000, 0.75);
    return {
      name: file.name,
      type: 'image/jpeg',
      size: Math.round((dataUrl.length * 3) / 4),
      dataUrl,
    };
  }

  const maxDocBytes = 450 * 1024;
  if (file.size > maxDocBytes) {
    throw new Error(
      'Ce document dépasse 450 Ko. Réduisez le PDF ou envoyez une capture d’écran.'
    );
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire ce document.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });

  return {
    name: file.name,
    type: file.type || 'application/octet-stream',
    size: file.size,
    dataUrl,
  };
}
