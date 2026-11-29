/**
 * Procesa, recorta en proporción cuadrada centrada (1:1) y comprime una imagen de perfil
 * seleccionada por el usuario (Chofer, Mecánico, Inspector o Super Admin) a un Data URL JPEG
 * compacto (192x192 px, ~10-16 KB) apto para persistencia instantánea en localStorage.
 */
export function processAvatarFile(file: File, maxSizePx: number = 192): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('El archivo seleccionado no es una imagen válida (JPG, PNG, WEBP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no compatible.'));
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = maxSizePx;
          canvas.height = maxSizePx;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(String(reader.result));
            return;
          }

          // Center-crop cuadrado 1:1
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;

          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, maxSizePx, maxSizePx);
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, maxSizePx, maxSizePx);

          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          resolve(dataUrl);
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
