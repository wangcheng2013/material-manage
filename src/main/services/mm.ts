import {
  execRun,
  getDb,
  nextId,
  nowIso,
  persistDb,
  queryAll,
  queryOne,
  removeMediaFiles
} from '../db'
import type { ListQuery, MmInput, ModelMaterial } from '../../shared/types'

type MmRow = Omit<ModelMaterial, 'tag_ids' | 'tag_names'>

const PATH_FIELDS: (keyof MmRow)[] = [
  'full_shot_path',
  'half_shot_path',
  'head_shot_path',
  'multi_views_shot',
  'head_magic_shot_path',
  'multi_views_magic_shot'
]

// 附加标签信息
function attachTags(rows: MmRow[]): ModelMaterial[] {
  if (rows.length === 0) return []
  const ids = rows.map((r) => r.id)
  const placeholders = ids.map(() => '?').join(',')
  const links = queryAll<{ mm_id: string; tag_id: string; tag_name: string }>(
    `SELECT mm_tag.mm_id as mm_id, tag.id as tag_id, tag.name as tag_name
     FROM mm_tag JOIN tag ON tag.id = mm_tag.tag_id
     WHERE mm_tag.mm_id IN (${placeholders})`,
    ids
  )
  const map = new Map<string, { ids: string[]; names: string[] }>()
  for (const link of links) {
    if (!map.has(link.mm_id)) map.set(link.mm_id, { ids: [], names: [] })
    const item = map.get(link.mm_id)!
    item.ids.push(link.tag_id)
    item.names.push(link.tag_name)
  }
  return rows.map((r) => {
    const t = map.get(r.id) || { ids: [], names: [] }
    return { ...r, tag_ids: t.ids, tag_names: t.names }
  })
}

// 设置 MM 标签关联
function setMmTags(mmId: string, tagIds: string[] = []): void {
  const database = getDb()
  database.run('DELETE FROM mm_tag WHERE mm_id = ?', [mmId])
  const unique = [...new Set(tagIds.filter(Boolean))]
  for (const tagId of unique) {
    database.run('INSERT INTO mm_tag (mm_id, tag_id) VALUES (?, ?)', [mmId, tagId])
  }
  persistDb()
}

// 列表查询
export function listMm(query: ListQuery = {}): ModelMaterial[] {
  let sql = 'SELECT * FROM model_material WHERE 1=1'
  const params: unknown[] = []
  const keyword = query.keyword?.trim()
  if (keyword) {
    sql += ` AND (
      model_desc LIKE ? OR IFNULL(model_prompt,'') LIKE ? OR IFNULL(model_comment,'') LIKE ? OR id LIKE ?
      OR id IN (
        SELECT mm_tag.mm_id FROM mm_tag JOIN tag ON tag.id = mm_tag.tag_id WHERE tag.name LIKE ?
      )
    )`
    const like = `%${keyword}%`
    params.push(like, like, like, like, like)
  }
  if (query.tagIds && query.tagIds.length > 0) {
    const placeholders = query.tagIds.map(() => '?').join(',')
    sql += ` AND id IN (SELECT mm_id FROM mm_tag WHERE tag_id IN (${placeholders}))`
    params.push(...query.tagIds)
  }
  sql += ' ORDER BY create_time DESC, id DESC'
  return attachTags(queryAll<MmRow>(sql, params))
}

// 获取单条
export function getMm(id: string): ModelMaterial | null {
  const row = queryOne<MmRow>('SELECT * FROM model_material WHERE id = ?', [id])
  if (!row) return null
  return attachTags([row])[0]
}

// 创建模特素材
export function createMm(input: MmInput): ModelMaterial {
  const desc = input.model_desc?.trim()
  if (!desc) throw new Error('模特描写必填')
  const id = nextId('MM')
  const t = nowIso()
  execRun(
    `INSERT INTO model_material (
      id, model_desc, model_prompt, model_comment,
      full_shot_path, half_shot_path, head_shot_path, multi_views_shot, head_magic_shot_path,
      multi_views_magic_shot, create_time, modify_time
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      desc,
      input.model_prompt || null,
      input.model_comment || null,
      input.full_shot_path || null,
      input.half_shot_path || null,
      input.head_shot_path || null,
      input.multi_views_shot || null,
      input.head_magic_shot_path || null,
      input.multi_views_magic_shot || null,
      t,
      t
    ]
  )
  setMmTags(id, input.tag_ids)
  return getMm(id)!
}

// 更新模特素材
export function updateMm(id: string, input: MmInput): ModelMaterial {
  const existing = getMm(id)
  if (!existing) throw new Error('模特素材不存在')
  const desc = input.model_desc?.trim()
  if (!desc) throw new Error('模特描写必填')

  for (const field of PATH_FIELDS) {
    const nextVal = input[field as keyof MmInput]
    if (nextVal !== undefined && nextVal !== existing[field]) {
      removeMediaFiles(existing[field])
    }
  }

  execRun(
    `UPDATE model_material SET
      model_desc = ?, model_prompt = ?, model_comment = ?,
      full_shot_path = ?, half_shot_path = ?, head_shot_path = ?,
      multi_views_shot = ?, head_magic_shot_path = ?, multi_views_magic_shot = ?, modify_time = ?
    WHERE id = ?`,
    [
      desc,
      input.model_prompt ?? null,
      input.model_comment ?? null,
      input.full_shot_path !== undefined ? input.full_shot_path : existing.full_shot_path,
      input.half_shot_path !== undefined ? input.half_shot_path : existing.half_shot_path,
      input.head_shot_path !== undefined ? input.head_shot_path : existing.head_shot_path,
      input.multi_views_shot !== undefined ? input.multi_views_shot : existing.multi_views_shot,
      input.head_magic_shot_path !== undefined
        ? input.head_magic_shot_path
        : existing.head_magic_shot_path,
      input.multi_views_magic_shot !== undefined
        ? input.multi_views_magic_shot
        : existing.multi_views_magic_shot,
      nowIso(),
      id
    ]
  )
  if (input.tag_ids !== undefined) setMmTags(id, input.tag_ids)
  return getMm(id)!
}

// 删除模特素材及媒体
export function removeMm(id: string): void {
  const existing = getMm(id)
  if (!existing) throw new Error('模特素材不存在')
  for (const field of PATH_FIELDS) {
    removeMediaFiles(existing[field])
  }
  execRun('DELETE FROM mm_tag WHERE mm_id = ?', [id])
  execRun('DELETE FROM model_material WHERE id = ?', [id])
}
