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

export async function decodeQrFromFile(file: Blob): Promise<string | null> {
  const img = await loadImage(file)
  const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector
  if (BD) {
    try { const r = await new BD({ formats: ['qr_code'] }).detect(img); if (r[0]?.rawValue) return r[0].rawValue } catch { /* pada na jsQR */ }
  }
  const { default: jsQR } = await import('jsqr')
  // Fotografije telefonom su velike; QR se pouzdanije čita na manjoj slici, pa se probaju dve veličine.
  for (const max of [1200, 2000, 700]) {
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale)
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(img, 0, 0, w, h)
    const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'attemptBoth' })
    if (code?.data) return code.data
  }
  return null
}
