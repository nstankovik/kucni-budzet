import { useEffect, useRef, useState } from 'react'

/** Skeniranje uživo: kamera telefona, čita svaki kadar dok ne pronađe QR kod. */
export function CameraScanner({ onResult, onClose }: { onResult: (text: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const done = useRef(onResult)
  useEffect(() => { done.current = onResult })

  useEffect(() => {
    let stream: MediaStream | null = null, timer = 0, stopped = false
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
        if (stopped) return
        const v = video.current!; v.srcObject = stream; await v.play()
        const { default: jsQR } = await import('jsqr')
        let n = 0
        const tick = () => {
          if (stopped) return
          if (v.videoWidth) {
            // Naizmenično: ceo kadar i uvećan centar, umanjeno radi brzine.
            const crop = n++ % 2 ? 0.6 : 1
            const sw = v.videoWidth * crop, sh = v.videoHeight * crop
            const k = Math.min(1, 720 / Math.max(sw, sh))
            canvas.width = Math.round(sw * k); canvas.height = Math.round(sh * k)
            ctx.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height)
            const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' })
            if (code?.data) { stopped = true; done.current(code.data); return }
          }
          timer = window.setTimeout(tick, 150)
        }
        tick()
      } catch (e) {
        setError((e as Error).name === 'NotAllowedError'
          ? 'Pristup kameri nije dozvoljen. Dozvolite kameru za ovu aplikaciju u podešavanjima telefona, ili koristite „Izaberi sliku”.'
          : `Kamera nije dostupna: ${(e as Error).message}`)
      }
    })()
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()) }
  }, [])

  return (
    <div role="dialog" aria-label="Skeniranje kamerom" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/90 p-4">
      <div className="relative w-full max-w-md overflow-hidden rounded-xl">
        <video ref={video} playsInline muted className="w-full" />
        <div className="pointer-events-none absolute inset-[20%] rounded-lg border-2 border-white/80" />
      </div>
      <p className="text-center text-sm text-white">{error ?? 'Usmerite kameru na QR kod računa (NBS IPS QR) i držite mirno.'}</p>
      <button type="button" className="btn-ghost bg-white px-4 py-2" onClick={onClose}>Zatvori</button>
    </div>
  )
}
