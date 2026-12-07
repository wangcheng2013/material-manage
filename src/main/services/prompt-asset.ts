import { execRun, getDb, nextId, nowIso, persistDb, queryAll, queryOne, removeMediaFiles } from '../db'
import type { ListQuery, PromptAsset, PromptAssetInput } from '../../shared/types'

export type PromptKind = 'SS' | 'HK'

const META: Record<
  PromptKind,
  { table: string; tagTable: string; idCol: string; label: string }
> = {
  SS: { table: 'ss_style', tagTable: 'ss_tag', idCol: 'ss_id', label: '风格' },
  HK: { table: 'hk_hook', tagTable: 'hk_tag', idCol: 'hk_id', label: '勾子' }
}

type AssetRow = Omit<PromptAsset, 'tag_ids' | 'tag_names'>

const PATH_FIELDS: (keyof AssetRow)[] = ['demo_video_path', 'demo_pic_path']

// 附加标签
function attachTags(kind: PromptKind, rows: AssetRow[]): PromptAsset[] {
  if (rows.length === 0) return []
  const meta = META[kind]
  const ids = rows.map((r) => r.id)
  const placeholders = ids.map(() => '?').join(',')
  const links = queryAll<{ asset_id: string; tag_id: string; tag_name: string }>(
    `SELECT ${meta.tagTable}.${meta.idCol} as asset_id, tag.id as tag_id, tag.name as tag_name
     FROM ${meta.tagTable} JOIN tag ON tag.id = ${meta.tagTable}.tag_id
     WHERE ${meta.tagTable}.${meta.idCol} IN (${placeholders})`,
    ids
  )
  const map = new Map<string, { ids: string[]; names: string[] }>()
  for (const link of links) {
    if (!map.has(link.asset_id)) map.set(link.asset_id, { ids: [], names: [] })
    const item = map.get(link.asset_id)!
    item.ids.push(link.tag_id)
    item.names.push(link.tag_name)
  }
  return rows.map((r) => {
    const t = map.get(r.id) || { ids: [], names: [] }
    return {
      ...r,
      is_valid: Number(r.is_valid) === 0 ? 0 : 1,
      tag_ids: t.ids,
      tag_names: t.names
    }
  })
}

// 写入标签关联
function setTags(kind: PromptKind, assetId: string, tagIds: string[] = []): void {
  const meta = META[kind]
  const database = getDb()
  database.run(`DELETE FROM ${meta.tagTable} WHERE ${meta.idCol} = ?`, [assetId])
  const unique = [...new Set(tagIds.filter(Boolean))]
  for (const tagId of unique) {
    database.run(`INSERT INTO ${meta.tagTable} (${meta.idCol}, tag_id) VALUES (?, ?)`, [
      assetId,
      tagId
    ])
  }
  persistDb()
}

// 列表查询
export function listPromptAssets(kind: PromptKind, query: ListQuery = {}): PromptAsset[] {
  const meta = META[kind]
  let sql = `SELECT * FROM ${meta.table} WHERE 1=1`
  const params: unknown[] = []
  const keyword = query.keyword?.trim()
  if (keyword) {
    sql += ` AND (
      name LIKE ? OR IFNULL(description,'') LIKE ?
      OR main_prompt LIKE ? OR IFNULL(struct_prompt,'') LIKE ? OR IFNULL(main_prompt_en,'') LIKE ?
      OR IFNULL(struct_prompt_en,'') LIKE ? OR id LIKE ?
      OR id IN (
        SELECT ${meta.tagTable}.${meta.idCol} FROM ${meta.tagTable}
        JOIN tag ON tag.id = ${meta.tagTable}.tag_id WHERE tag.name LIKE ?
      )
    )`
    const like = `%${keyword}%`
    params.push(like, like, like, like, like, like, like, like)
  }
  if (query.tagIds && query.tagIds.length > 0) {
    const placeholders = query.tagIds.map(() => '?').join(',')
    sql += ` AND id IN (SELECT ${meta.idCol} FROM ${meta.tagTable} WHERE tag_id IN (${placeholders}))`
    params.push(...query.tagIds)
  }
  if (query.isValid === 0 || query.isValid === 1) {
    sql += ' AND IFNULL(is_valid, 1) = ?'
    params.push(query.isValid)
  }
  sql += ' ORDER BY create_time DESC, id DESC'
  return attachTags(kind, queryAll<AssetRow>(sql, params))
}

// 获取单条
export function getPromptAsset(kind: PromptKind, id: string): PromptAsset | null {
  const meta = META[kind]
  const row = queryOne<AssetRow>(`SELECT * FROM ${meta.table} WHERE id = ?`, [id])
  if (!row) return null
  return attachTags(kind, [row])[0]
}

// 创建
export function createPromptAsset(kind: PromptKind, input: PromptAssetInput): PromptAsset {
  const meta = META[kind]
  const name = input.name?.trim()
  if (!name) throw new Error(`${meta.label}名称必填`)
  const main = input.main_prompt?.trim()
  if (!main) throw new Error(`${meta.label}核心提示词必填`)
  const id = nextId(kind)
  const t = nowIso()
  const isValid = Number(input.is_valid) === 0 ? 0 : 1
  execRun(
    `INSERT INTO ${meta.table} (
      id, name, description, main_prompt, struct_prompt, main_prompt_en, struct_prompt_en,
      demo_video_path, demo_pic_path, is_valid, create_time, modify_time
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      name,
      input.description?.trim() || null,
      main,
      input.struct_prompt || null,
      input.main_prompt_en || null,
      input.struct_prompt_en || null,
      input.demo_video_path || null,
      input.demo_pic_path || null,
      isValid,
      t,
      t
    ]
  )
  setTags(kind, id, input.tag_ids)
  return getPromptAsset(kind, id)!
}

// 更新
export function updatePromptAsset(
  kind: PromptKind,
  id: string,
  input: PromptAssetInput
): PromptAsset {
  const meta = META[kind]
  const existing = getPromptAsset(kind, id)
  if (!existing) throw new Error(`${meta.label}不存在`)
  const name = input.name?.trim()
  if (!name) throw new Error(`${meta.label}名称必填`)
  const main = input.main_prompt?.trim()
  if (!main) throw new Error(`${meta.label}核心提示词必填`)

  for (const field of PATH_FIELDS) {
    const nextVal = input[field]
    if (nextVal !== undefined && nextVal !== existing[field]) {
      removeMediaFiles(existing[field])
    }
  }

  execRun(
    `UPDATE ${meta.table} SET
      name = ?, description = ?,
      main_prompt = ?, struct_prompt = ?, main_prompt_en = ?, struct_prompt_en = ?,
      demo_video_path = ?, demo_pic_path = ?, is_valid = ?, modify_time = ?
    WHERE id = ?`,
    [
      name,
      input.description?.trim() || null,
      main,
      input.struct_prompt ?? null,
      input.main_prompt_en ?? null,
      input.struct_prompt_en ?? null,
      input.demo_video_path !== undefined ? input.demo_video_path : existing.demo_video_path,
      input.demo_pic_path !== undefined ? input.demo_pic_path : existing.demo_pic_path,
      input.is_valid === undefined ? existing.is_valid : Number(input.is_valid) === 0 ? 0 : 1,
      nowIso(),
      id
    ]
  )
  if (input.tag_ids !== undefined) setTags(kind, id, input.tag_ids)
  return getPromptAsset(kind, id)!
}

// 删除
export function removePromptAsset(kind: PromptKind, id: string): void {
  const meta = META[kind]
  const existing = getPromptAsset(kind, id)
  if (!existing) throw new Error(`${meta.label}不存在`)
  for (const field of PATH_FIELDS) {
    removeMediaFiles(existing[field])
  }
  execRun(`DELETE FROM ${meta.tagTable} WHERE ${meta.idCol} = ?`, [id])
  execRun(`DELETE FROM ${meta.table} WHERE id = ?`, [id])
}
