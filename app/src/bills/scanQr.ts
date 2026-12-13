// Čita QR kod sa fotografije računa: prvo ugrađeni BarcodeDetector (Android/Chrome), inače jsQR (radi i na iPhone-u).
type Detector = { detect: (src: ImageBitmapSource) => Promise<{ rawValue: string }[]> }

async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000) }
}

/** Isečak slike (udeo širine/visine oko centra) umanjen na najdužu stranu `max`, u koracima od pola radi oštrine. */
function pixels(img: HTMLImageElement, crop: number, max: number): ImageData {
  const sw = img.naturalWidth * crop, sh = img.naturalHeight * crop
  const sx = (img.naturalWidth - sw) / 2, sy = (img.naturalHeight - sh) / 2
  let src: CanvasImageSource = img
  let w = sw, h = sh, x = sx, y = sy
  const target = Math.min(1, max / Math.max(sw, sh))
  const tw = Math.max(1, Math.round(sw * target)), th = Math.max(1, Math.round(sh * target))
  // Telefonske slike (4000+ px) umanjene odjednom gube fine module QR koda; zato se prepolovljavaju.
  while (w / 2 > tw) {
    const c = document.createElement('canvas'); c.width = Math.round(w / 2); c.height = Math.round(h / 2)
    const cx = c.getContext('2d')!; cx.imageSmoothingQuality = 'high'
    cx.drawImage(src, x, y, w, h, 0, 0, c.width, c.height)
    src = c; w = c.width; h = c.height; x = 0; y = 0
  }
  const canvas = document.createElement('canvas'); canvas.width = tw; canvas.height = th
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, x, y, w, h, 0, 0, tw, th)
  return ctx.getImageData(0, 0, tw, th)
}

/** Redosled pokušaja: cela slika u više veličina, pa uvećani centar (QR je obično u sredini fotografije). */
export const ATTEMPTS: [crop: number, max: number][] = [
  [1, 800], [1, 600], [1, 1000], [1, 500], [1, 1200], [1, 400],
  [0.6, 600], [0.6, 800], [0.6, 450], [0.4, 500], [0.4, 350], [1, 1600],
]

export async function decodeQrFromFile(file: Blob): Promise<string | null> {
  const img = await loadImage(file)
  const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector
  if (BD) {
    try { const r = await new BD({ formats: ['qr_code'] }).detect(img); if (r[0]?.rawValue) return r[0].rawValue } catch { /* pada na jsQR */ }
  }
  const { default: jsQR } = await import('jsqr')
  for (const [crop, max] of ATTEMPTS) {
    const d = pixels(img, crop, max)
    const code = jsQR(d.data, d.width, d.height, { inversionAttempts: 'dontInvert' })
    if (code?.data) return code.data
  }
  return null
}
