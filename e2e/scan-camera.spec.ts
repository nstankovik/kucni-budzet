import { expect, test } from '@playwright/test'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { login } from './helpers'

// Lažna kamera: video sa QR kodom računa, kao da je telefon usmeren na nalog za plaćanje.
type QRCode = { create: (t: string, o?: object) => { modules: { size: number; get: (r: number, c: number) => number } } }
const QR = createRequire(import.meta.url)('qrcode') as QRCode
const DIR = new URL('./test-results/', import.meta.url).pathname
const VIDEO = DIR + 'kamera-qr.y4m'
{
  mkdirSync(DIR, { recursive: true })
  const m = QR.create('K:PR|V:01|C:1|R:840000000077777755|N:JKP Kamera Grejanje|I:RSD10194,00|SF:221|S:Grejanje 11/2030|RO:973010906153').modules
  const W = 640, H = 480, cell = 8, off = Math.round((W - m.size * cell) / 2), top = Math.round((H - m.size * cell) / 2)
  const px = Buffer.alloc(W * H, 235) // svetlo siv papir
  for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) if (m.get(r, c))
    for (let y = 0; y < cell; y++) px.fill(20, (top + r * cell + y) * W + off + c * cell, (top + r * cell + y) * W + off + (c + 1) * cell)
  writeFileSync(DIR + 'kamera-qr.pgm', Buffer.concat([Buffer.from(`P5\n${W} ${H}\n255\n`), px]))
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-i', DIR + 'kamera-qr.pgm', '-t', '1', '-r', '10', '-pix_fmt', 'yuv420p', VIDEO])
}

test.use({ permissions: ['camera'], launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${VIDEO}`] } })

test('skeniranje kamerom uživo popunjava račun', async ({ page }) => {
  await page.addInitScript(() => { delete (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector })
  await login(page, 'negovan')
  await page.goto('/racuni/novi')
  await page.getByRole('button', { name: 'Skeniraj kamerom' }).click()
  await expect(page.getByRole('dialog', { name: 'Skeniranje kamerom' })).toBeVisible()
  await expect(page.getByRole('status')).toContainText('JKP Kamera Grejanje (novi primalac), 10.194,00 RSD', { timeout: 15000 })
  await expect(page.getByRole('dialog', { name: 'Skeniranje kamerom' })).toHaveCount(0)
  await expect(page.getByLabel('Poziv na broj')).toHaveValue('3010906153')
  await expect(page.getByLabel('Mesec')).toHaveValue('2030-11')
})
