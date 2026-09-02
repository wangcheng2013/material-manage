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
import type { ListQuery, PdInput, ProductMaterial } from '../../shared/types'

type PdRow = Omit<ProductMaterial, 'tag_ids' | 'tag_names'>

type ImagePathField =
  | 'sku_full_path'
  | 'sku_log_path'
  | 'sku_material_path'
  | 'sku_single_path_1'
  | 'sku_single_path_2'
  | 'sku_single_path_3'
  | 'sku_single_path_4'
  | 'sku_single_path_5'
  | 'sku_single_path_6'
  | 'sku_single_path_7'
  | 'sku_single_path_8'

const PATH_FIELDS: ImagePathField[] = [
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
]

// 附加标签信息
function attachTags(rows: PdRow[]): ProductMaterial[] {
  if (rows.length === 0) return []
  const ids = rows.map((r) => r.id)
  const placeholders = ids.map(() => '?').join(',')
  const links = queryAll<{ pd_id: string; tag_id: string; tag_name: string }>(
    `SELECT pd_tag.pd_id as pd_id, tag.id as tag_id, tag.name as tag_name
     FROM pd_tag JOIN tag ON tag.id = pd_tag.tag_id
     WHERE pd_tag.pd_id IN (${placeholders})`,
    ids
  )
  const map = new Map<string, { ids: string[]; names: string[] }>()
  for (const link of links) {
    if (!map.has(link.pd_id)) map.set(link.pd_id, { ids: [], names: [] })
    const item = map.get(link.pd_id)!
    item.ids.push(link.tag_id)
    item.names.push(link.tag_name)
  }
  return rows.map((r) => {
    const t = map.get(r.id) || { ids: [], names: [] }
    return { ...r, tag_ids: t.ids, tag_names: t.names }
  })
}

// 设置商品标签关联
function setPdTags(pdId: string, tagIds: string[] = []): void {
  const database = getDb()
  database.run('DELETE FROM pd_tag WHERE pd_id = ?', [pdId])
  const unique = Array.from(new Set(tagIds.filter(Boolean)))
  for (const tagId of unique) {
    database.run('INSERT INTO pd_tag (pd_id, tag_id) VALUES (?, ?)', [pdId, tagId])
  }
  persistDb()
}

// 取路径字段更新值
function pathValue(
  input: PdInput,
  existing: ProductMaterial,
  field: ImagePathField
): string | null {
  if (input[field] !== undefined) return input[field] ?? null
  return existing[field]
}

// 列表查询
export function listPd(query: ListQuery = {}): ProductMaterial[] {
  let sql = 'SELECT * FROM product_material WHERE 1=1'
  const params: unknown[] = []
  const keyword = query.keyword?.trim()
  if (keyword) {
    sql += ` AND (
      sku_name LIKE ? OR IFNULL(sku_sellpoint,'') LIKE ? OR IFNULL(sku_user,'') LIKE ?
      OR IFNULL(sku_space,'') LIKE ? OR IFNULL(sku_material,'') LIKE ?
      OR IFNULL(comment,'') LIKE ? OR id LIKE ?
      OR id IN (
        SELECT pd_tag.pd_id FROM pd_tag JOIN tag ON tag.id = pd_tag.tag_id WHERE tag.name LIKE ?
      )
    )`
    const like = `%${keyword}%`
    params.push(like, like, like, like, like, like, like, like)
  }
  if (query.tagIds && query.tagIds.length > 0) {
    const placeholders = query.tagIds.map(() => '?').join(',')
    sql += ` AND id IN (SELECT pd_id FROM pd_tag WHERE tag_id IN (${placeholders}))`
    params.push(...query.tagIds)
  }
  sql += ' ORDER BY create_time DESC, id DESC'
  return attachTags(queryAll<PdRow>(sql, params))
}

// 获取单条
export function getPd(id: string): ProductMaterial | null {
  const row = queryOne<PdRow>('SELECT * FROM product_material WHERE id = ?', [id])
  if (!row) return null
  return attachTags([row])[0]
}

// 创建商品素材
export function createPd(input: PdInput): ProductMaterial {
  const name = input.sku_name?.trim()
  if (!name) throw new Error('商品名称必填')
  const id = nextId('SKU')
  const t = nowIso()
  execRun(
    `INSERT INTO product_material (
      id, sku_name, sku_sellpoint, sku_user, sku_space, sku_material,
      sku_full_path, sku_log_path, sku_material_path,
      sku_single_path_1, sku_single_path_2, sku_single_path_3, sku_single_path_4,
      sku_single_path_5, sku_single_path_6, sku_single_path_7, sku_single_path_8,
      comment, create_time, modify_time
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      name,
      input.sku_sellpoint || null,
      input.sku_user || null,
      input.sku_space || null,
      input.sku_material || null,
      input.sku_full_path || null,
      input.sku_log_path || null,
      input.sku_material_path || null,
      input.sku_single_path_1 || null,
      input.sku_single_path_2 || null,
      input.sku_single_path_3 || null,
      input.sku_single_path_4 || null,
      input.sku_single_path_5 || null,
      input.sku_single_path_6 || null,
      input.sku_single_path_7 || null,
      input.sku_single_path_8 || null,
      input.comment || null,
      t,
      t
    ]
  )
  setPdTags(id, input.tag_ids)
  return getPd(id)!
}

// 更新商品素材
export function updatePd(id: string, input: PdInput): ProductMaterial {
  const existing = getPd(id)
  if (!existing) throw new Error('商品素材不存在')
  const name = input.sku_name?.trim()
  if (!name) throw new Error('商品名称必填')

  for (const field of PATH_FIELDS) {
    const nextVal = input[field]
    if (nextVal !== undefined && nextVal !== existing[field]) {
      removeMediaFiles(existing[field])
    }
  }

  execRun(
    `UPDATE product_material SET
      sku_name = ?, sku_sellpoint = ?, sku_user = ?, sku_space = ?, sku_material = ?,
      sku_full_path = ?, sku_log_path = ?, sku_material_path = ?,
      sku_single_path_1 = ?, sku_single_path_2 = ?, sku_single_path_3 = ?, sku_single_path_4 = ?,
      sku_single_path_5 = ?, sku_single_path_6 = ?, sku_single_path_7 = ?, sku_single_path_8 = ?,
      comment = ?, modify_time = ?
    WHERE id = ?`,
    [
      name,
      input.sku_sellpoint ?? null,
      input.sku_user ?? null,
      input.sku_space ?? null,
      input.sku_material ?? null,
      pathValue(input, existing, 'sku_full_path'),
      pathValue(input, existing, 'sku_log_path'),
      pathValue(input, existing, 'sku_material_path'),
      pathValue(input, existing, 'sku_single_path_1'),
      pathValue(input, existing, 'sku_single_path_2'),
      pathValue(input, existing, 'sku_single_path_3'),
      pathValue(input, existing, 'sku_single_path_4'),
      pathValue(input, existing, 'sku_single_path_5'),
      pathValue(input, existing, 'sku_single_path_6'),
      pathValue(input, existing, 'sku_single_path_7'),
      pathValue(input, existing, 'sku_single_path_8'),
      input.comment ?? null,
      nowIso(),
      id
    ]
  )
  if (input.tag_ids !== undefined) setPdTags(id, input.tag_ids)
  return getPd(id)!
}

// 删除商品素材及媒体
export function removePd(id: string): void {
  const existing = getPd(id)
  if (!existing) throw new Error('商品素材不存在')
  for (const field of PATH_FIELDS) {
    removeMediaFiles(existing[field])
  }
  execRun('DELETE FROM pd_tag WHERE pd_id = ?', [id])
  execRun('DELETE FROM product_material WHERE id = ?', [id])
}
