import http from 'http'
import { URL } from 'url'
import { getVt } from './services/vt'
import { getMm } from './services/mm'
import { getPd } from './services/pd'
import { getRmmGroup } from './services/rmm-group'
import { getRmmMaterial, listRmmMaterials } from './services/rmm-material'
import { getPromptAsset } from './services/prompt-asset'
import { toAbsMediaPath } from './db'
import type { VtTemplate } from '../shared/types'

const DEFAULT_PORT = 18765

let server: http.Server | null = null
let listeningPort = 0

type JsonBody = Record<string, unknown>

// 写出 JSON 响应
function sendJson(
  res: http.ServerResponse,
  status: number,
  body: JsonBody
): void {
  const raw = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  })
  res.end(raw)
}

// 将相对媒体路径转成绝对路径，便于外部程序取用
function withAbsMedia<T extends Record<string, unknown>>(row: T, fields: string[]): T {
  const next = { ...row }
  for (const field of fields) {
    const rel = next[field]
    if (typeof rel === 'string' && rel) {
      ;(next as Record<string, unknown>)[`${field}_abs`] = toAbsMediaPath(rel)
    }
  }
  return next
}

// 规范化整数分辨率字段
function asIntOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null
}

// 规范化时长字段（秒）
function asDurationOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) / 1000 : null
}

// 组装 VT API 响应（含分辨率、时长与绝对路径）
function toVtApiData(row: VtTemplate): Record<string, unknown> {
  const data = withAbsMedia({ ...row } as unknown as Record<string, unknown>, [
    'demo_video_path',
    'source_video_path'
  ])
  data.demo_video_width = asIntOrNull(row.demo_video_width)
  data.demo_video_height = asIntOrNull(row.demo_video_height)
  data.demo_video_duration = asDurationOrNull(row.demo_video_duration)
  data.source_video_width = asIntOrNull(row.source_video_width)
  data.source_video_height = asIntOrNull(row.source_video_height)
  data.source_video_duration = asDurationOrNull(row.source_video_duration)
  data.is_valid = Number(row.is_valid) === 0 ? 0 : 1
  data.has_model = Number(row.has_model) === 1 ? 1 : 0
  return data
}

// 处理请求
function handleRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    })
    res.end()
    return
  }

  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, error: '仅支持 GET' })
    return
  }

  try {
    const host = req.headers.host || `127.0.0.1:${listeningPort}`
    const url = new URL(req.url || '/', `http://${host}`)
    const pathname = url.pathname.replace(/\/+$/, '') || '/'

    if (pathname === '/api/health') {
      sendJson(res, 200, { ok: true, data: { status: 'up', port: listeningPort } })
      return
    }

    const vtMatch = pathname.match(/^\/api\/vt\/([^/]+)$/)
    const vtId = vtMatch?.[1] || url.searchParams.get('id') || ''
    if (pathname === '/api/vt' || vtMatch) {
      if (!vtId) {
        sendJson(res, 400, { ok: false, error: '缺少模板 ID，例如 /api/vt/VT00001' })
        return
      }
      const row = getVt(decodeURIComponent(vtId))
      if (!row) {
        sendJson(res, 404, { ok: false, error: `未找到模板：${vtId}` })
        return
      }
      sendJson(res, 200, { ok: true, data: toVtApiData(row) })
      return
    }

    const mmMatch = pathname.match(/^\/api\/mm\/([^/]+)$/)
    const mmId = mmMatch?.[1] || (pathname === '/api/mm' ? url.searchParams.get('id') : null)
    if (mmMatch || pathname === '/api/mm') {
      if (!mmId) {
        sendJson(res, 400, { ok: false, error: '缺少模特 ID，例如 /api/mm/MM00001' })
        return
      }
      const row = getMm(decodeURIComponent(mmId))
      if (!row) {
        sendJson(res, 404, { ok: false, error: `未找到模特：${mmId}` })
        return
      }
      sendJson(res, 200, {
        ok: true,
        data: withAbsMedia(row as unknown as Record<string, unknown>, [
          'full_shot_path',
          'half_shot_path',
          'head_shot_path',
          'head_magic_shot_path',
          'multi_views_shot',
          'multi_views_magic_shot'
        ])
      })
      return
    }

    const skuMatch = pathname.match(/^\/api\/sku\/([^/]+)$/)
    const skuId = skuMatch?.[1] || (pathname === '/api/sku' ? url.searchParams.get('id') : null)
    if (skuMatch || pathname === '/api/sku') {
      if (!skuId) {
        sendJson(res, 400, { ok: false, error: '缺少商品 ID，例如 /api/sku/SKU00001' })
        return
      }
      const row = getPd(decodeURIComponent(skuId))
      if (!row) {
        sendJson(res, 404, { ok: false, error: `未找到商品：${skuId}` })
        return
      }
      sendJson(res, 200, {
        ok: true,
        data: withAbsMedia(row as unknown as Record<string, unknown>, [
          'sku_full_path',
          'sku_log_path',
          'sku_material_path',
          'sku_single_path_1',
          'sku_single_path_2',
          'sku_single_path_3',
          'sku_single_path_4',
          'sku_single_path_5',
          'sku_single_path_6',
          'sku_single_path_7',
          'sku_single_path_8'
        ])
      })
      return
    }

    const rmmMatch = pathname.match(/^\/api\/rmm\/([^/]+)$/)
    const rmmId = rmmMatch?.[1] || (pathname === '/api/rmm' ? url.searchParams.get('id') : null)
    if (rmmMatch || pathname === '/api/rmm') {
      if (!rmmId) {
        sendJson(res, 400, { ok: false, error: '缺少 RMM ID，例如 /api/rmm/RMM00001' })
        return
      }
      const row = getRmmMaterial(decodeURIComponent(rmmId))
      if (!row) {
        sendJson(res, 404, { ok: false, error: `未找到远程模特素材：${rmmId}` })
        return
      }
      const group = getRmmGroup(row.group_id)
      sendJson(res, 200, {
        ok: true,
        data: {
          ...withAbsMedia(row as unknown as Record<string, unknown>, [
            'half_shot_path',
            'multi_views_shot'
          ]),
          group,
          asset_ref: row.asset_ref
        }
      })
      return
    }

    const rmmGroupMatch = pathname.match(/^\/api\/rmm-group\/([^/]+)$/)
    const rmmGroupId =
      rmmGroupMatch?.[1] || (pathname === '/api/rmm-group' ? url.searchParams.get('id') : null)
    if (rmmGroupMatch || pathname === '/api/rmm-group') {
      if (!rmmGroupId) {
        sendJson(res, 400, { ok: false, error: '缺少分组 ID，例如 /api/rmm-group/RMMG00001' })
        return
      }
      const group = getRmmGroup(decodeURIComponent(rmmGroupId))
      if (!group) {
        sendJson(res, 404, { ok: false, error: `未找到远程素材分组：${rmmGroupId}` })
        return
      }
      const materials = listRmmMaterials({ groupId: group.id })
      sendJson(res, 200, { ok: true, data: { ...group, materials } })
      return
    }

    const promptRoutes = [
      { prefix: 'ss', kind: 'SS' as const, sample: 'SS00001', label: '风格' },
      { prefix: 'hk', kind: 'HK' as const, sample: 'HK00001', label: '勾子' }
    ]
    for (const route of promptRoutes) {
      const match = pathname.match(new RegExp(`^/api/${route.prefix}/([^/]+)$`))
      const assetId =
        match?.[1] || (pathname === `/api/${route.prefix}` ? url.searchParams.get('id') : null)
      if (match || pathname === `/api/${route.prefix}`) {
        if (!assetId) {
          sendJson(res, 400, {
            ok: false,
            error: `缺少${route.label} ID，例如 /api/${route.prefix}/${route.sample}`
          })
          return
        }
        const row = getPromptAsset(route.kind, decodeURIComponent(assetId))
        if (!row) {
          sendJson(res, 404, { ok: false, error: `未找到${route.label}：${assetId}` })
          return
        }
        sendJson(res, 200, {
          ok: true,
          data: {
            ...withAbsMedia(row as unknown as Record<string, unknown>, [
              'demo_video_path',
              'demo_pic_path'
            ]),
            tags: row.tag_names.join(',')
          }
        })
        return
      }
    }

    sendJson(res, 404, {
      ok: false,
      error: '接口不存在',
      hint: [
        'GET /api/health',
        'GET /api/vt/VT00001',
        'GET /api/vt?id=VT00001',
        'GET /api/mm/MM00001',
        'GET /api/sku/SKU00001',
        'GET /api/rmm/RMM00001',
        'GET /api/rmm-group/RMMG00001',
        'GET /api/ss/SS00001',
        'GET /api/hk/HK00001'
      ]
    })
  } catch (e: unknown) {
    sendJson(res, 500, {
      ok: false,
      error: e instanceof Error ? e.message : String(e)
    })
  }
}

// 启动本地 API 服务
export function startApiServer(
  port = Number(process.env.MATERIAL_API_PORT) || DEFAULT_PORT
): Promise<number> {
  if (server) return Promise.resolve(listeningPort)

  return new Promise((resolve, reject) => {
    server = http.createServer(handleRequest)
    server.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE' && port < DEFAULT_PORT + 20) {
        server = null
        void startApiServer(port + 1).then(resolve).catch(reject)
        return
      }
      reject(err)
    })
    server.listen(port, '127.0.0.1', () => {
      listeningPort = port
      console.log(`[api] http://127.0.0.1:${port}`)
      resolve(port)
    })
  })
}

// 停止 API 服务
export function stopApiServer(): void {
  if (!server) return
  server.close()
  server = null
  listeningPort = 0
}

// 当前 API 根地址
export function getApiBaseUrl(): string | null {
  if (!listeningPort) return null
  return `http://127.0.0.1:${listeningPort}`
}
