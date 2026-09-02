import { dialog } from 'electron'
import fs from 'fs'
import path from 'path'
import { getMediaRoot } from './db'
import type { MediaPickMultiResult, MediaPickResult } from '../shared/types'

// 将源文件复制到 media 子目录，返回相对路径
export function copyFileToMedia(sourcePath: string, subDir: string, fileName?: string): string {
  const destDir = path.join(getMediaRoot(), subDir)
  fs.mkdirSync(destDir, { recursive: true })
  const base = fileName || path.basename(sourcePath)
  const unique = `${Date.now()}_${base}`
  const destAbs = path.join(destDir, unique)
  fs.copyFileSync(sourcePath, destAbs)
  return path.join(subDir, unique).replace(/\\/g, '/')
}

// 生成 VT 视频相对路径：vt/{VT编号}_demo_时间戳.ext
function buildVtVideoRelPath(
  role: 'demo' | 'source',
  options: { vtId?: string; draftId?: string },
  ext: string
): string {
  const ts = Date.now()
  const fileName = options.vtId
    ? `${options.vtId}_${role}_${ts}${ext}`
    : `_draft_${options.draftId}_${role}_${ts}${ext}`
  return path.join('vt', fileName).replace(/\\/g, '/')
}

// 复制 VT 视频并规范命名
export function copyVtVideo(
  sourcePath: string,
  role: 'demo' | 'source',
  options: { vtId?: string; draftId?: string }
): string {
  const ext = path.extname(sourcePath) || '.mp4'
  const destRel = buildVtVideoRelPath(role, options, ext)
  const destAbs = path.join(getMediaRoot(), destRel)
  fs.mkdirSync(path.dirname(destAbs), { recursive: true })
  fs.copyFileSync(sourcePath, destAbs)
  return destRel
}

// 新建 VT 后，将草稿视频迁入正式命名
export function finalizeVtDraftMedia(
  vtId: string,
  demoPath: string | null | undefined,
  sourcePath: string | null | undefined
): { demo: string | null; source: string | null } {
  return {
    demo: finalizeOneVtMedia(vtId, demoPath, 'demo'),
    source: finalizeOneVtMedia(vtId, sourcePath, 'source')
  }
}

// 是否为草稿路径（可安全删除）
function isDraftVtPath(relativePath: string): boolean {
  const base = path.basename(relativePath)
  return base.startsWith('_draft_') || relativePath.includes('/_draft/')
}

// 将单条路径规范为 vt/{vtId}_{role}_{timestamp}.ext
export function finalizeOneVtMedia(
  vtId: string,
  relativePath: string | null | undefined,
  role: 'demo' | 'source'
): string | null {
  if (!relativePath) return null
  const abs = path.join(getMediaRoot(), relativePath)
  if (!fs.existsSync(abs)) return relativePath

  const base = path.basename(relativePath)
  // 已是当前编号的正式命名，直接复用
  if (base.startsWith(`${vtId}_${role}_`)) {
    return relativePath.replace(/\\/g, '/')
  }

  const ext = path.extname(abs) || '.mp4'
  const destRel = buildVtVideoRelPath(role, { vtId }, ext)
  const destAbs = path.join(getMediaRoot(), destRel)
  fs.mkdirSync(path.dirname(destAbs), { recursive: true })
  fs.copyFileSync(abs, destAbs)

  // 仅删除草稿文件；复制自其他 VT 的源文件保留
  if (isDraftVtPath(relativePath)) {
    try {
      fs.unlinkSync(abs)
    } catch {
      // ignore
    }
  }
  return destRel
}

// 弹窗选择单个文件并复制入库
export async function pickAndCopy(options: {
  filters?: Electron.FileFilter[]
  subDir: string
}): Promise<MediaPickResult | null> {
  const result = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: options.filters
  })
  if (result.canceled || !result.filePaths[0]) return null
  const source = result.filePaths[0]
  const relativePath = copyFileToMedia(source, options.subDir)
  return { relativePath, fileName: path.basename(source) }
}

// 弹窗选择 VT 视频并规范命名
export async function pickVtVideo(options: {
  role: 'demo' | 'source'
  vtId?: string
  draftId?: string
  filters?: Electron.FileFilter[]
}): Promise<MediaPickResult | null> {
  if (!options.vtId && !options.draftId) {
    throw new Error('需要 vtId 或 draftId')
  }
  const result = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: options.filters ?? [
      { name: '视频', extensions: ['mp4', 'mov', 'webm', 'avi', 'mkv'] }
    ]
  })
  if (result.canceled || !result.filePaths[0]) return null
  const source = result.filePaths[0]
  const relativePath = copyVtVideo(source, options.role, {
    vtId: options.vtId,
    draftId: options.draftId
  })
  return { relativePath, fileName: path.basename(relativePath) }
}

// 弹窗选择多个文件并复制入库
export async function pickAndCopyMultiple(options: {
  filters?: Electron.FileFilter[]
  subDir: string
}): Promise<MediaPickMultiResult | null> {
  const result = await dialog.showOpenDialog({
    properties: ['openFile', 'multiSelections'],
    filters: options.filters
  })
  if (result.canceled || result.filePaths.length === 0) return null
  const relativePaths: string[] = []
  const fileNames: string[] = []
  for (const source of result.filePaths) {
    relativePaths.push(copyFileToMedia(source, options.subDir))
    fileNames.push(path.basename(source))
  }
  return { relativePaths, fileNames }
}
