import { message } from 'antd'

type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string }

// 解包 IPC 结果，失败时弹出错误
export async function unwrap<T>(promise: Promise<ApiResult<T>>): Promise<T> {
  const res = await promise
  if (!res.ok) {
    message.error(res.error)
    throw new Error(res.error)
  }
  return res.data
}

// 截断长文本
export function ellipsis(text: string | null | undefined, max = 40): string {
  if (!text) return '-'
  return text.length > max ? text.slice(0, max) + '…' : text
}

// 格式化时间显示
export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '-'
  try {
    return new Date(iso).toLocaleString('zh-CN')
  } catch {
    return iso
  }
}

// Select 下拉按 label / value 模糊匹配（支持中文标签名）
export function filterSelectOption(
  input: string,
  option?: { label?: unknown; value?: unknown }
): boolean {
  const q = input.trim().toLowerCase()
  if (!q) return true
  const label = String(option?.label ?? '').toLowerCase()
  const value = String(option?.value ?? '').toLowerCase()
  return label.includes(q) || value.includes(q)
}

// 读取视频分辨率与时长（秒，用于入库后写入数据库）
export function probeVideoSize(
  mediaUrl: string
): Promise<{ width: number | null; height: number | null; duration: number | null }> {
  return new Promise((resolve) => {
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      const duration =
        Number.isFinite(video.duration) && video.duration > 0
          ? Math.round(video.duration * 1000) / 1000
          : null
      resolve({
        width: video.videoWidth > 0 ? video.videoWidth : null,
        height: video.videoHeight > 0 ? video.videoHeight : null,
        duration
      })
      video.removeAttribute('src')
      video.load()
    }
    video.onerror = () => resolve({ width: null, height: null, duration: null })
    video.src = mediaUrl
  })
}

// 格式化视频时长（秒 → 可读文本）
export function formatVideoDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return '-'
  const total = Math.round(seconds)
  const m = Math.floor(total / 60)
  const s = total % 60
  if (m <= 0) return `${s} 秒`
  return `${m}:${String(s).padStart(2, '0')}`
}

// 计算 VT 卡片展示用宽高比
export function vtPreviewAspect(item: {
  demo_video_path: string | null
  demo_video_width: number | null
  demo_video_height: number | null
  source_video_path: string | null
  source_video_width: number | null
  source_video_height: number | null
}): string | undefined {
  const useDemo = Boolean(item.demo_video_path)
  const w = useDemo ? item.demo_video_width : item.source_video_width
  const h = useDemo ? item.demo_video_height : item.source_video_height
  if (w && h && w > 0 && h > 0) return `${w} / ${h}`
  return undefined
}
