import { execRun, nextId, nowIso, queryAll, queryOne } from '../db'
import type { RmmGroup, RmmGroupDetail, RmmGroupInput } from '../../shared/types'
import { remoteCreateGroup, remoteGetGroupDetail, remoteUpdateGroup } from './rmm-remote'

type RmmGroupRow = Omit<RmmGroup, 'material_count'>

// 附加组内素材数量
function attachMaterialCount(rows: RmmGroupRow[]): RmmGroup[] {
  if (rows.length === 0) return []
  const ids = rows.map((r) => r.id)
  const placeholders = ids.map(() => '?').join(',')
  const counts = queryAll<{ group_id: string; material_count: number }>(
    `SELECT group_id, COUNT(*) as material_count FROM rmm_material
     WHERE group_id IN (${placeholders}) GROUP BY group_id`,
    ids
  )
  const map = new Map(counts.map((c) => [c.group_id, Number(c.material_count) || 0]))
  return rows.map((r) => ({ ...r, material_count: map.get(r.id) || 0 }))
}

// 列出远程素材分组
export function listRmmGroups(keyword?: string): RmmGroup[] {
  let sql = 'SELECT * FROM rmm_group WHERE sync_status != ?'
  const params: unknown[] = ['deleted']
  const q = keyword?.trim()
  if (q) {
    sql += ` AND (name LIKE ? OR IFNULL(description,'') LIKE ? OR id LIKE ?)`
    const like = `%${q}%`
    params.push(like, like, like)
  }
  sql += ' ORDER BY create_time DESC, id DESC'
  return attachMaterialCount(queryAll<RmmGroupRow>(sql, params))
}

// 获取单条分组
export function getRmmGroup(id: string): RmmGroup | null {
  const row = queryOne<RmmGroupRow>(
    'SELECT * FROM rmm_group WHERE id = ? AND sync_status != ?',
    [id, 'deleted']
  )
  if (!row) return null
  return attachMaterialCount([row])[0]
}

// 创建远程素材分组
export function createRmmGroup(input: RmmGroupInput): RmmGroup {
  const name = input.name?.trim()
  if (!name) throw new Error('分组名称必填')
  if (name.length > 64) throw new Error('分组名称不能超过 64 字符')
  const desc = input.description?.trim() || null
  if (desc && desc.length > 300) throw new Error('分组描述不能超过 300 字符')

  const id = nextId('RMMG')
  const t = nowIso()
  execRun(
    `INSERT INTO rmm_group (
      id, name, description, group_type, sync_status, create_time, modify_time
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, name, desc, input.group_type?.trim() || 'AIGC', 'pending', t, t]
  )
  return getRmmGroup(id)!
}

// 更新远程素材分组
export function updateRmmGroup(id: string, input: RmmGroupInput): RmmGroup {
  const existing = getRmmGroup(id)
  if (!existing) throw new Error('分组不存在')
  const name = input.name?.trim()
  if (!name) throw new Error('分组名称必填')
  if (name.length > 64) throw new Error('分组名称不能超过 64 字符')
  const desc = input.description?.trim() || null
  if (desc && desc.length > 300) throw new Error('分组描述不能超过 300 字符')

  const nameChanged = name !== existing.name
  const descChanged = desc !== existing.description
  let syncStatus = existing.sync_status
  if (existing.remote_group_local_id && (nameChanged || descChanged)) {
    syncStatus = 'pending'
  }

  execRun(
    `UPDATE rmm_group SET name = ?, description = ?, group_type = ?, sync_status = ?, modify_time = ? WHERE id = ?`,
    [name, desc, input.group_type?.trim() || existing.group_type || 'AIGC', syncStatus, nowIso(), id]
  )
  return getRmmGroup(id)!
}

// 删除远程素材分组
export function removeRmmGroup(id: string): void {
  const existing = getRmmGroup(id)
  if (!existing) throw new Error('分组不存在')
  const used = queryOne('SELECT id FROM rmm_material WHERE group_id = ? LIMIT 1', [id])
  if (used) throw new Error('分组下仍有素材，无法删除')
  execRun('DELETE FROM rmm_group WHERE id = ?', [id])
}

// 同步分组到远程
export async function syncRmmGroup(id: string): Promise<RmmGroup> {
  const existing = getRmmGroup(id)
  if (!existing) throw new Error('分组不存在')

  execRun(
    `UPDATE rmm_group SET sync_status = ?, sync_error = NULL, modify_time = ? WHERE id = ?`,
    ['syncing', nowIso(), id]
  )

  try {
    if (existing.remote_group_local_id) {
      await remoteUpdateGroup(existing.remote_group_local_id, existing.name, existing.description)
      const t = nowIso()
      execRun(
        `UPDATE rmm_group SET sync_status = ?, last_sync_time = ?, modify_time = ? WHERE id = ?`,
        ['synced', t, t, id]
      )
    } else {
      const result = await remoteCreateGroup(existing.name, existing.description)
      const t = nowIso()
      execRun(
        `UPDATE rmm_group SET
          remote_group_local_id = ?, remote_group_id = ?, remote_group_status = ?,
          sync_status = ?, sync_error = NULL, last_sync_time = ?, modify_time = ?
        WHERE id = ?`,
        [result.id, result.groupId, 1, 'synced', t, t, id]
      )
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e)
    execRun(
      `UPDATE rmm_group SET sync_status = ?, sync_error = ?, modify_time = ? WHERE id = ?`,
      ['failed', msg, nowIso(), id]
    )
    throw new Error(msg)
  }

  return getRmmGroup(id)!
}

// 获取分组详情（本地 + 远程组信息）
export async function getRmmGroupDetail(id: string): Promise<RmmGroupDetail> {
  const local = getRmmGroup(id)
  if (!local) throw new Error('分组不存在')

  if (!local.remote_group_local_id) {
    return { local, remote: null, remote_error: null }
  }

  try {
    const remote = await remoteGetGroupDetail(local.remote_group_local_id)
    if (remote.status != null && remote.status !== local.remote_group_status) {
      execRun(
        `UPDATE rmm_group SET remote_group_status = ?, remote_group_id = COALESCE(?, remote_group_id), modify_time = ? WHERE id = ?`,
        [remote.status, remote.groupId || null, nowIso(), id]
      )
    }
    const refreshed = getRmmGroup(id) || local
    return { local: refreshed, remote, remote_error: null }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e)
    return { local, remote: null, remote_error: msg }
  }
}
