import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { toJpeg } from 'html-to-image'

const NATIVE_EXPORT_FOLDER = 'aman-invoice'

export type FileDeliveryResult = 'downloaded' | 'saved' | 'shared'

const sanitizeFilename = (filename: string): string =>
  filename.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-')

const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener('load', () => {
      const result = String(reader.result || '')
      resolve(result.includes(',') ? result.split(',')[1] : result)
    })
    reader.addEventListener('error', () => reject(new Error('File gagal dibaca.')))
    reader.readAsDataURL(file)
  })

const writeNativeFile = async (
  file: File,
  directory: Directory,
): Promise<{ path: string; uri: string }> => {
  const path = `${NATIVE_EXPORT_FOLDER}/${sanitizeFilename(file.name)}`
  const data = await fileToBase64(file)
  const result = await Filesystem.writeFile({
    data,
    directory,
    path,
    recursive: true,
  })
  const uri = result.uri || (await Filesystem.getUri({ directory, path })).uri

  return { path, uri }
}

const writeNativeFileWithPermissionRetry = async (
  file: File,
  directory: Directory,
): Promise<{ path: string; uri: string }> => {
  try {
    return await writeNativeFile(file, directory)
  } catch (error) {
    if (directory === Directory.Documents && Capacitor.getPlatform() === 'android') {
      await Filesystem.requestPermissions().catch(() => undefined)
      return writeNativeFile(file, directory)
    }

    throw error
  }
}

const shareNativeFile = async (file: File, shareData: ShareData = {}): Promise<void> => {
  const { uri } = await writeNativeFile(file, Directory.Cache)
  await Share.share({
    dialogTitle: `Bagikan ${file.name}`,
    files: [uri],
    text: shareData.text,
    title: shareData.title || file.name,
  })
}

export const nodeToJpgFile = async (node: HTMLElement, filename: string): Promise<File> => {
  const dataUrl = await toJpeg(node, {
    backgroundColor: '#ffffff',
    cacheBust: true,
    pixelRatio: 2,
    quality: 0.95,
  })
  const response = await fetch(dataUrl)
  const blob = await response.blob()
  return new File([blob], filename, { type: 'image/jpeg' })
}

export const nodeToPdfFile = async (node: HTMLElement, filename: string): Promise<File> => {
  const { jsPDF } = await import('jspdf')
  const dataUrl = await toJpeg(node, {
    backgroundColor: '#ffffff',
    cacheBust: true,
    pixelRatio: 2,
    quality: 0.98,
  })
  const pdf = new jsPDF({ format: 'a4', orientation: 'portrait', unit: 'mm' })
  const imageProperties = pdf.getImageProperties(dataUrl)
  const margin = 10
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const contentWidth = pageWidth - margin * 2
  const imageHeight = (imageProperties.height * contentWidth) / imageProperties.width
  const pageContentHeight = pageHeight - margin * 2

  let pageIndex = 0
  let renderedHeight = 0

  while (renderedHeight < imageHeight) {
    if (pageIndex > 0) {
      pdf.addPage()
    }

    pdf.addImage(dataUrl, 'JPEG', margin, margin - renderedHeight, contentWidth, imageHeight)
    renderedHeight += pageContentHeight
    pageIndex += 1
  }

  const blob = pdf.output('blob')
  return new File([blob], filename, { type: 'application/pdf' })
}

export const downloadFile = (file: File): void => {
  const url = URL.createObjectURL(file)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = file.name
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const saveOrDownloadFile = async (file: File): Promise<FileDeliveryResult> => {
  if (Capacitor.isNativePlatform()) {
    try {
      await writeNativeFileWithPermissionRetry(file, Directory.Documents)
      return 'saved'
    } catch {
      await shareNativeFile(file, {
        title: file.name,
        text: 'Simpan atau bagikan file dari AMAN Invoice.',
      })
      return 'shared'
    }
  }

  downloadFile(file)
  return 'downloaded'
}

export const shareOrDownloadFile = async (
  file: File,
  shareData: ShareData,
): Promise<FileDeliveryResult> => {
  if (Capacitor.isNativePlatform()) {
    try {
      await shareNativeFile(file, shareData)
      return 'shared'
    } catch {
      await writeNativeFileWithPermissionRetry(file, Directory.Documents)
      return 'saved'
    }
  }

  const canShareFile = Boolean(navigator.canShare?.({ files: [file] }))

  if (canShareFile) {
    await navigator.share({
      ...shareData,
      files: [file],
    })
    return 'shared'
  }

  downloadFile(file)
  return 'downloaded'
}

export const shareOrDownloadImage = shareOrDownloadFile
