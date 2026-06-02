$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$apkPath = Join-Path $root 'android\app\build\outputs\apk\release\app-release.apk'
$releaseDir = Join-Path $root 'release'
$releaseCopy = Join-Path $releaseDir 'aman-invoice-release-signed.apk'

function Invoke-CheckedNative {
  param(
    [Parameter(Mandatory = $true)]
    [string] $FilePath,
    [Parameter(Mandatory = $true)]
    [string[]] $Arguments
  )

  & $FilePath @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "$FilePath gagal dengan exit code $LASTEXITCODE."
  }
}

if (!(Test-Path $apkPath)) {
  throw "APK release tidak ditemukan: $apkPath. Jalankan npm run android:release dulu."
}

$sdkRootCandidates = @(
  $env:ANDROID_HOME,
  $env:ANDROID_SDK_ROOT,
  'C:\Android\sdk',
  'C:\android\sdk',
  "$env:LOCALAPPDATA\Android\Sdk"
) | Where-Object { $_ -and (Test-Path $_) }

if (!$sdkRootCandidates.Length) {
  throw 'Android SDK tidak ditemukan. Set ANDROID_HOME atau ANDROID_SDK_ROOT.'
}

$buildToolsRoot = Join-Path $sdkRootCandidates[0] 'build-tools'
if (!(Test-Path $buildToolsRoot)) {
  throw "Folder build-tools tidak ditemukan di $($sdkRootCandidates[0])."
}

$buildTools = Get-ChildItem -Path $buildToolsRoot -Directory |
  Sort-Object -Property Name -Descending |
  Select-Object -First 1

if (!$buildTools) {
  throw "Android build-tools kosong di $buildToolsRoot."
}

$apksigner = Join-Path $buildTools.FullName 'apksigner.bat'
$zipalign = Join-Path $buildTools.FullName 'zipalign.exe'

if (!(Test-Path $apksigner)) {
  throw "apksigner tidak ditemukan di $($buildTools.FullName)."
}

if (Test-Path $zipalign) {
  Invoke-CheckedNative -FilePath $zipalign -Arguments @('-c', '-p', '4', $apkPath)
} else {
  Write-Host "zipalign tidak ditemukan, melewati pemeriksaan alignment."
}

Invoke-CheckedNative -FilePath $apksigner -Arguments @('verify', '--print-certs', $apkPath)

New-Item -Path $releaseDir -ItemType Directory -Force | Out-Null
Copy-Item -Path $apkPath -Destination $releaseCopy -Force

Write-Host "Release APK signed dan terverifikasi:"
Write-Host $apkPath
Write-Host "Salinan siap upload:"
Write-Host $releaseCopy
