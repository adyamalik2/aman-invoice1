import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const root = process.cwd()
const publicDir = path.join(root, 'android', 'app', 'src', 'main', 'assets', 'public')
const indexPath = path.join(publicDir, 'index.html')

if (!existsSync(publicDir) || !existsSync(indexPath)) {
  console.log('Android web assets belum tersedia, melewati persiapan asset APK.')
  process.exit(0)
}

const pwaAssetPatterns = [
  /^registerSW\.js$/,
  /^sw\.js$/,
  /^manifest\.webmanifest$/,
  /^workbox-.*\.js$/,
]

let indexHtml = readFileSync(indexPath, 'utf8')
indexHtml = indexHtml
  .replace(/\s*<link\s+rel=["']manifest["'][^>]*>/gi, '')
  .replace(/\s*<script\s+id=["']vite-plugin-pwa:register-sw["'][^>]*><\/script>/gi, '')

writeFileSync(indexPath, indexHtml)

for (const entry of readdirSync(publicDir)) {
  if (pwaAssetPatterns.some((pattern) => pattern.test(entry))) {
    rmSync(path.join(publicDir, entry), { force: true, recursive: true })
  }
}

console.log('Android APK assets prepared: PWA service worker files removed.')
