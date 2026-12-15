const MAX_WIDTH = 1200;
const MAX_HEIGHT = 900;
const OUTPUT_QUALITY = 0.85;

export async function resizeImage(
  file: File,
  maxWidth = MAX_WIDTH,
  maxHeight = MAX_HEIGHT,
): Promise<File> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;

      if (width <= maxWidth && height <= maxHeight) {
        resolve(file);
        return;
      }

      const ratio = Math.min(maxWidth / width, maxHeight / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas 2D context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Failed to encode resized image'));
            return;
          }
          // Honor the blob's actual MIME type (e.g. Safari falls back to image/png
          // when WebP encoding is unsupported) so server magic-byte checks match.
          const outputType = blob.type || 'image/webp';
          const ext =
            outputType === 'image/png'
              ? '.png'
              : outputType === 'image/jpeg'
                ? '.jpg'
                : '.webp';
          const outputName = /\.[^.]+$/.test(file.name)
            ? file.name.replace(/\.[^.]+$/, ext)
            : `${file.name}${ext}`;
          resolve(new File([blob], outputName, { type: outputType }));
        },
        'image/webp',
        OUTPUT_QUALITY,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load image for resizing'));
    };

    img.src = objectUrl;
  });
}
