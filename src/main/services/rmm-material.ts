import {
  execRun,
  getDb,
  nextId,
  nowIso,
  persistDb,
  queryAll,
  queryOne,
  removeMediaFiles,
  toPublicMediaUrl
} from '../db'
import type { RmmListQuery, RmmMaterial, RmmMaterialInput } from '../../shared/types'
import { getRmmGroup } from './rmm-group'
import {
  remoteCreateAsset,
  remoteDeleteAsset,
  remoteGetAssetDetail,
  remotePollAssetUntilDone
} from './rmm-remote'

type RmmMaterialRow = Omit<RmmMaterial, 'tag_ids' | 'tag_names' | 'group_name' | 'asset_ref'>

const PATH_FIELDS: (keyof RmmMaterialRow)[] = ['half_shot_path', 'multi_views_shot']

// 校验并规范化手写的公网 URL
function normalizePublicUrl(url: string | null | undefined, required = false): string | null {
  const v = url?.trim()
  if (!v) {
    if (required) throw new Error('public_url 必填')
    return null
  }
  if (!/^https?:\/\//i.test(v)) throw new Error('public_url 必须是 HTTP/HTTPS 公网地址')
  if (v.length > 2048) throw new Error('public_url 长度不能超过 2048 字符')
  return v
}

// 解析同步用的公网 URL：优先手写 public_url，否则用前缀 + 多视图
function resolveSyncPublicUrl(material: RmmMaterialRow): string {
  const manual = normalizePublicUrl(material.public_url)
  if (manual) return manual
  if (material.multi_views_shot) return toPublicMediaUrl(material.multi_views_shot)
  throw new Error('请填写 public_url，或配置公网 URL 前缀并上传多视图')
}

// 附加标签与分组名
function attachMeta(rows: RmmMaterialRow[]): RmmMaterial[] {
  if (rows.length === 0) return []
  const ids = rows.map((r) => r.id)
  const placeholders = ids.map(() => '?').join(',')
  const links = queryAll<{ rmm_id: string; tag_id: string; tag_name: string }>(
    `SELECT rmm_tag.rmm_id as rmm_id, tag.id as tag_id, tag.name as tag_name
     FROM rmm_tag JOIN tag ON tag.id = rmm_tag.tag_id
     WHERE rmm_tag.rmm_id IN (${placeholders})`,
    ids
  )
  const tagMap = new Map<string, { ids: string[]; names: string[] }>()
  for (const link of links) {
    if (!tagMap.has(link.rmm_id)) tagMap.set(link.rmm_id, { ids: [], names: [] })
    const item = tagMap.get(link.rmm_id)!
    item.ids.push(link.tag_id)
    item.names.push(link.tag_name)
  }

  const groupIds = [...new Set(rows.map((r) => r.group_id))]
  const gPlaceholders = groupIds.map(() => '?').join(',')
  const groups = queryAll<{ id: string; name: string }>(
    `SELECT id, name FROM rmm_group WHERE id IN (${gPlaceholders})`,
    groupIds
  )
  const groupMap = new Map(groups.map((g) => [g.id, g.name]))

  return rows.map((r) => {
    const t = tagMap.get(r.id) || { ids: [], names: [] }
    return {
      ...r,
      group_name: groupMap.get(r.group_id) || r.group_id,
      tag_ids: t.ids,
      tag_names: t.names,
      asset_ref: r.remote_asset_id ? `asset://${r.remote_asset_id}` : null
    }
  })
}

// 设置 RMM 标签关联
function setRmmTags(rmmId: string, tagIds: string[] = []): void {
  const database = getDb()
  database.run('DELETE FROM rmm_tag WHERE rmm_id = ?', [rmmId])
  const unique = [...new Set(tagIds.filter(Boolean))]
  for (const tagId of unique) {
    database.run('INSERT INTO rmm_tag (rmm_id, tag_id) VALUES (?, ?)', [rmmId, tagId])
  }
  persistDb()
}

// 校验分组存在
function assertGroupExists(groupId: string): void {
  const group = getRmmGroup(groupId)
  if (!group) throw new Error('所选分组不存在')
}

// 列出远程模特素材
export function listRmmMaterials(query: RmmListQuery = {}): RmmMaterial[] {
  let sql = 'SELECT * FROM rmm_material WHERE 1=1'
  const params: unknown[] = []
  const keyword = query.keyword?.trim()
  if (keyword) {
    sql += ` AND (
      model_desc LIKE ? OR IFNULL(model_prompt,'') LIKE ? OR IFNULL(model_comment,'') LIKE ? OR id LIKE ?
      OR id IN (
        SELECT rmm_tag.rmm_id FROM rmm_tag JOIN tag ON tag.id = rmm_tag.tag_id WHERE tag.name LIKE ?
      )
    )`
    const like = `%${keyword}%`
    params.push(like, like, like, like, like)
  }
  if (query.groupId) {
    sql += ' AND group_id = ?'
    params.push(query.groupId)
  }
  if (query.syncStatus) {
    sql += ' AND sync_status = ?'
    params.push(query.syncStatus)
  }
  if (query.tagIds && query.tagIds.length > 0) {
    const placeholders = query.tagIds.map(() => '?').join(',')
    sql += ` AND id IN (SELECT rmm_id FROM rmm_tag WHERE tag_id IN (${placeholders}))`
    params.push(...query.tagIds)
  }
  sql += ' ORDER BY create_time DESC, id DESC'
  return attachMeta(queryAll<RmmMaterialRow>(sql, params))
}

// 获取单条远程模特素材
export function getRmmMaterial(id: string): RmmMaterial | null {
  const row = queryOne<RmmMaterialRow>('SELECT * FROM rmm_material WHERE id = ?', [id])
  if (!row) return null
  return attachMeta([row])[0]
}

// 创建远程模特素材
export function createRmmMaterial(input: RmmMaterialInput): RmmMaterial {
  const groupId = input.group_id?.trim()
  if (!groupId) throw new Error('请选择所属分组')
  assertGroupExists(groupId)
  const desc = input.model_desc?.trim()
  if (!desc) throw new Error('模特描写必填')
  const publicUrl = normalizePublicUrl(input.public_url, true)

  const id = nextId('RMM')
  const t = nowIso()
  execRun(
    `INSERT INTO rmm_material (
      id, group_id, model_desc, model_prompt, model_comment,
      half_shot_path, multi_views_shot, public_url, sync_status, create_time, modify_time
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      groupId,
      desc,
      input.model_prompt || null,
      input.model_comment || null,
      input.half_shot_path || null,
      input.multi_views_shot || null,
      publicUrl,
      'none',
      t,
      t
    ]
  )
  setRmmTags(id, input.tag_ids)
  return getRmmMaterial(id)!
}

// 更新远程模特素材
export function updateRmmMaterial(id: string, input: RmmMaterialInput): RmmMaterial {
  const existing = getRmmMaterial(id)
  if (!existing) throw new Error('远程模特素材不存在')
  const groupId = input.group_id?.trim()
  if (!groupId) throw new Error('请选择所属分组')
  assertGroupExists(groupId)
  const desc = input.model_desc?.trim()
  if (!desc) throw new Error('模特描写必填')
  const publicUrl =
    input.public_url !== undefined
      ? normalizePublicUrl(input.public_url, true)
      : existing.public_url

  for (const field of PATH_FIELDS) {
    const nextVal = input[field as keyof RmmMaterialInput]
    if (nextVal !== undefined && nextVal !== existing[field]) {
      removeMediaFiles(existing[field])
    }
  }

  const nextMulti =
    input.multi_views_shot !== undefined ? input.multi_views_shot : existing.multi_views_shot
  const multiChanged =
    input.multi_views_shot !== undefined && input.multi_views_shot !== existing.multi_views_shot
  const publicUrlChanged =
    input.public_url !== undefined && publicUrl !== existing.public_url
  const groupChanged = groupId !== existing.group_id
  let syncStatus = existing.sync_status
  if (multiChanged || publicUrlChanged || groupChanged) {
    syncStatus = existing.remote_asset_local_id ? 'pending' : 'none'
  }

  execRun(
    `UPDATE rmm_material SET
      group_id = ?, model_desc = ?, model_prompt = ?, model_comment = ?,
      half_shot_path = ?, multi_views_shot = ?, public_url = ?, sync_status = ?, modify_time = ?
    WHERE id = ?`,
    [
      groupId,
      desc,
      input.model_prompt ?? null,
      input.model_comment ?? null,
      input.half_shot_path !== undefined ? input.half_shot_path : existing.half_shot_path,
      nextMulti,
      publicUrl,
      syncStatus,
      nowIso(),
      id
    ]
  )
  if (input.tag_ids !== undefined) setRmmTags(id, input.tag_ids)
  return getRmmMaterial(id)!
}

// 删除远程模特素材
export async function removeRmmMaterial(id: string): Promise<void> {
  const existing = getRmmMaterial(id)
  if (!existing) throw new Error('远程模特素材不存在')

  if (existing.remote_asset_local_id) {
    try {
      await remoteDeleteAsset(existing.remote_asset_local_id)
    } catch {
      // 本地优先：远程删除失败仍继续删本地
    }
  }

  for (const field of PATH_FIELDS) {
    removeMediaFiles(existing[field])
  }
  execRun('DELETE FROM rmm_tag WHERE rmm_id = ?', [id])
  execRun('DELETE FROM rmm_material WHERE id = ?', [id])
}

// 同步远程模特素材
export async function syncRmmMaterial(id: string): Promise<RmmMaterial> {
  const existing = getRmmMaterial(id)
  if (!existing) throw new Error('远程模特素材不存在')

  const group = getRmmGroup(existing.group_id)
  if (!group) throw new Error('所属分组不存在')
  if (group.sync_status !== 'synced' || !group.remote_group_local_id) {
    throw new Error('请先同步所属分组到远程')
  }

  execRun(
    `UPDATE rmm_material SET sync_status = ?, sync_error = NULL, modify_time = ? WHERE id = ?`,
    ['syncing', nowIso(), id]
  )

  try {
    const publicUrl = resolveSyncPublicUrl(existing)

    if (existing.remote_asset_local_id) {
      try {
        await remoteDeleteAsset(existing.remote_asset_local_id)
      } catch {
        // 旧素材可能已不存在，继续创建新素材
      }
    }

    const created = await remoteCreateAsset({
      groupId: group.remote_group_local_id,
      url: publicUrl,
      name: existing.id
    })

    execRun(
      `UPDATE rmm_material SET
        public_url = ?, remote_asset_local_id = ?, remote_asset_id = ?,
        remote_asset_status = ?, vendor_status = ?, error_msg = NULL,
        modify_time = ?
      WHERE id = ?`,
      [publicUrl, created.id, created.assetId, 0, 'Processing', nowIso(), id]
    )

    const asset = await remotePollAssetUntilDone(created.id, (tick) => {
      execRun(
        `UPDATE rmm_material SET
          remote_asset_status = ?, vendor_status = ?, error_msg = ?,
          vendor_url = ?, vendor_url_fetched_at = ?, modify_time = ?
        WHERE id = ?`,
        [
          tick.status ?? 0,
          tick.vendorStatus || 'Processing',
          tick.errorMsg || null,
          tick.vendorUrl || null,
          tick.vendorUrl ? nowIso() : null,
          nowIso(),
          id
        ]
      )
    })

    const t = nowIso()
    execRun(
      `UPDATE rmm_material SET
        remote_asset_status = ?, vendor_status = ?, error_msg = ?,
        vendor_url = ?, vendor_url_fetched_at = ?,
        sync_status = ?, sync_error = NULL, last_sync_time = ?, modify_time = ?
      WHERE id = ?`,
      [
        asset.status ?? 1,
        asset.vendorStatus || 'Active',
        asset.errorMsg || null,
        asset.vendorUrl || null,
        asset.vendorUrl ? t : null,
        'synced',
        t,
        t,
        id
      ]
    )
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e)
    execRun(
      `UPDATE rmm_material SET sync_status = ?, sync_error = ?, modify_time = ? WHERE id = ?`,
      ['failed', msg, nowIso(), id]
    )
    throw new Error(msg)
  }

  return getRmmMaterial(id)!
}

// 刷新远程素材状态（单次查询，不重新上传）
export async function refreshRmmMaterialStatus(id: string): Promise<RmmMaterial> {
  const existing = getRmmMaterial(id)
  if (!existing) throw new Error('远程模特素材不存在')
  if (!existing.remote_asset_local_id) throw new Error('素材尚未同步远程')

  const asset = await remoteGetAssetDetail(existing.remote_asset_local_id)
  const t = nowIso()
  const synced = asset.vendorStatus === 'Active' || asset.status === 1
  const failed = asset.vendorStatus === 'Failed' || asset.status === 2
  execRun(
    `UPDATE rmm_material SET
      remote_asset_status = ?, vendor_status = ?, error_msg = ?,
      vendor_url = ?, vendor_url_fetched_at = ?,
      sync_status = ?, sync_error = ?, last_sync_time = ?, modify_time = ?
    WHERE id = ?`,
    [
      asset.status ?? null,
      asset.vendorStatus || null,
      asset.errorMsg || null,
      asset.vendorUrl || null,
      asset.vendorUrl ? t : null,
      synced ? 'synced' : failed ? 'failed' : existing.sync_status,
      failed ? asset.errorMsg || '远程素材处理失败' : null,
      synced ? t : existing.last_sync_time,
      t,
      id
    ]
  )
  return getRmmMaterial(id)!
}
