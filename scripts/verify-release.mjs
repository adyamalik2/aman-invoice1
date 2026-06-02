import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const root = process.cwd()
const read = (filePath) => readFileSync(path.join(root, filePath), 'utf8')
const exists = (filePath) => existsSync(path.join(root, filePath))

const packageJson = JSON.parse(read('package.json'))
const requiredScripts = [
  'dev',
  'build',
  'preview',
  'test',
  'verify',
  'cap:add/android',
  'cap:sync',
  'android:debug',
  'android:release',
  'android:verify-release',
]

const checks = [
  ...requiredScripts.map((script) => ({
    label: `script ${script}`,
    pass: Boolean(packageJson.scripts?.[script]),
  })),
  {
    label: 'verify runs lint, test, and build',
    pass:
      packageJson.scripts?.verify?.includes('lint') &&
      packageJson.scripts?.verify?.includes('test') &&
      packageJson.scripts?.verify?.includes('build'),
  },
  {
    label: 'Capacitor app id',
    pass: read('capacitor.config.ts').includes("appId: 'id.web.amandigital.amaninvoice'"),
  },
  {
    label: 'Capacitor app name',
    pass: read('capacitor.config.ts').includes("appName: 'AMAN Invoice'"),
  },
  {
    label: 'PWA plugin configured',
    pass: read('vite.config.ts').includes('VitePWA') && read('vite.config.ts').includes("name: 'AMAN Invoice'"),
  },
  {
    label: 'PWA favicon exists',
    pass: exists('public/favicon.svg'),
  },
  {
    label: 'Android Gradle wrapper exists',
    pass: exists('android/gradlew.bat'),
  },
  {
    label: 'README documents APK output',
    pass: read('README.md').includes('android/app/build/outputs/apk/debug/app-debug.apk'),
  },
  {
    label: 'README documents release APK output',
    pass: read('README.md').includes('android/app/build/outputs/apk/release/app-release.apk'),
  },
  {
    label: 'cPanel cache rules are included',
    pass: exists('public/.htaccess') && read('public/.htaccess').includes('manifest\\.webmanifest'),
  },
  {
    label: 'README documents backup version',
    pass: read('README.md').includes('aman-invoice-v1'),
  },
]

const failed = checks.filter((check) => !check.pass)

checks.forEach((check) => {
  console.log(`${check.pass ? 'PASS' : 'FAIL'} ${check.label}`)
})

if (failed.length) {
  console.error(`Release readiness failed: ${failed.length} check(s).`)
  process.exitCode = 1
} else {
  console.log('Release readiness checks passed.')
}
