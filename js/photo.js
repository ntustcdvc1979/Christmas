// 把手機照片縮成可以放進 Firestore 文件（上限 1 MB）的 JPEG data URL。
const LIMIT = 330_000;

export async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let side = 1000;
    let quality = 0.82;
    for (let i = 0; i < 12; i++) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const out = c.toDataURL('image/jpeg', quality);
      if (out.length < LIMIT) return out;
      if (quality > 0.6) quality -= 0.1; else side *= 0.8;
    }
    throw new Error('too large');
  } finally {
    URL.revokeObjectURL(url);
  }
}
