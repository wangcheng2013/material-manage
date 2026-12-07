import { getRmmConfig } from '../db'

type RemoteError = { code?: number; message?: string }
type RemoteEnvelope<T> = {
  requestId?: string
  error: RemoteError | null
  result: T
}

export type RemoteAssetDetail = {
  id: number
  assetId?: string
  status?: number
  vendorStatus?: string
  errorMsg?: string | null
  vendorUrl?: string | null
}

export type RemoteGroupDetail = {
  id: number
  groupId?: string
  groupName?: string
  groupDesc?: string | null
  groupType?: string
  provider?: string
  pin?: string
  appId?: string
  refType?: number
  status?: number
  createTime?: string
  updateTime?: string
}

const POLL_INTERVAL_MS = 3000
const POLL_MAX_ATTEMPTS = 40

// 延迟指定毫秒
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// 发起 RMM 远程 OpenAPI 请求
async function rmmRequest<T>(
  method: string,
  apiPath: string,
  body?: unknown
): Promise<T> {
  const { rmm_api_base_url, rmm_api_key } = getRmmConfig()
  if (!rmm_api_base_url) throw new Error('请先在设置中配置 RMM API Base URL')
  if (!rmm_api_key) throw new Error('请先在设置中配置 RMM API Key')

  const base = rmm_api_base_url.replace(/\/+$/, '')
  const path = apiPath.startsWith('/') ? apiPath : `/${apiPath}`
  const auth = rmm_api_key.startsWith('Bearer ') ? rmm_api_key : `Bearer ${rmm_api_key}`

  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      Authorization: auth,
      'Content-Type': 'application/json',
      'x-jdcloud-request-id': `rmm-${Date.now()}`
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  })

  const text = await res.text()
  let json: RemoteEnvelope<T>
  try {
    json = JSON.parse(text) as RemoteEnvelope<T>
  } catch {
    throw new Error(`远程响应非 JSON（HTTP ${res.status}）`)
  }

  if (json.error) {
    throw new Error(json.error.message || `远程错误 ${json.error.code ?? res.status}`)
  }
  if (!res.ok) {
    throw new Error(`远程 HTTP ${res.status}`)
  }
  return json.result
}

// 创建远程素材组
export async function remoteCreateGroup(name: string, description?: string | null): Promise<{
  id: number
  groupId: string
}> {
  return rmmRequest('POST', '/v1/asset/group/create', {
    Name: name,
    Description: description || '',
    GroupType: 'AIGC'
  })
}

// 更新远程素材组
export async function remoteUpdateGroup(
  remoteLocalId: number,
  name: string,
  description?: string | null
): Promise<void> {
  await rmmRequest('POST', `/v1/asset/group/${remoteLocalId}`, {
    Name: name,
    Description: description || ''
  })
}

// 创建远程素材
export async function remoteCreateAsset(payload: {
  groupId: number
  url: string
  name?: string
}): Promise<{ id: number; assetId: string }> {
  return rmmRequest('POST', '/v1/asset/create', {
    groupId: payload.groupId,
    URL: payload.url,
    AssetType: 'Image',
    Name: payload.name || undefined
  })
}

// 删除远程素材
export async function remoteDeleteAsset(remoteLocalId: number): Promise<void> {
  await rmmRequest('DELETE', `/v1/asset/${remoteLocalId}`)
}

// 查询远程素材组详情
export async function remoteGetGroupDetail(remoteLocalId: number): Promise<RemoteGroupDetail> {
  const result = await rmmRequest<{ group: RemoteGroupDetail }>(
    'POST',
    `/v1/asset/group/detail/${remoteLocalId}`
  )
  return result.group
}

// 查询远程素材详情
export async function remoteGetAssetDetail(remoteLocalId: number): Promise<RemoteAssetDetail> {
  const result = await rmmRequest<{ asset: RemoteAssetDetail }>(
    'POST',
    `/v1/asset/detail/${remoteLocalId}`
  )
  return result.asset
}

// 轮询远程素材直至 Active 或 Failed
export async function remotePollAssetUntilDone(
  remoteLocalId: number,
  onTick?: (asset: RemoteAssetDetail) => void
): Promise<RemoteAssetDetail> {
  for (let i = 0; i < POLL_MAX_ATTEMPTS; i++) {
    const asset = await remoteGetAssetDetail(remoteLocalId)
    onTick?.(asset)
    const status = asset.vendorStatus || ''
    if (status === 'Active' || asset.status === 1) return asset
    if (status === 'Failed' || asset.status === 2) {
      throw new Error(asset.errorMsg || '远程素材处理失败')
    }
    await sleep(POLL_INTERVAL_MS)
  }
  throw new Error('远程素材处理超时，请稍后重试')
}
