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
import { finalizeVtDraftMedia, finalizeOneVtMedia } from '../media'
import type { ListQuery, VtInput, VtTemplate } from '../../shared/types'

type VtRow = Omit<VtTemplate, 'tag_ids' | 'tag_names'>

// 附加标签信息
function attachTags(rows: VtRow[]): VtTemplate[] {
  if (rows.length === 0) return []
  const ids = rows.map((r) => r.id)
  const placeholders = ids.map(() => '?').join(',')
  const links = queryAll<{ vt_id: string; tag_id: string; tag_name: string }>(
    `SELECT vt_tag.vt_id as vt_id, tag.id as tag_id, tag.name as tag_name
     FROM vt_tag JOIN tag ON tag.id = vt_tag.tag_id
     WHERE vt_tag.vt_id IN (${placeholders})`,
    ids
  )
  const map = new Map<string, { ids: string[]; names: string[] }>()
  for (const link of links) {
    if (!map.has(link.vt_id)) map.set(link.vt_id, { ids: [], names: [] })
    const item = map.get(link.vt_id)!
    item.ids.push(link.tag_id)
    item.names.push(link.tag_name)
  }
  return rows.map((r) => {
    const t = map.get(r.id) || { ids: [], names: [] }
    return {
      ...r,
      is_valid: Number(r.is_valid) === 0 ? 0 : 1,
      has_model: Number(r.has_model) === 1 ? 1 : 0,
      tag_ids: t.ids,
      tag_names: t.names
    }
  })
}

// 设置 VT 标签关联
function setVtTags(vtId: string, tagIds: string[] = []): void {
  const database = getDb()
  database.run('DELETE FROM vt_tag WHERE vt_id = ?', [vtId])
  const unique = [...new Set(tagIds.filter(Boolean))]
  for (const tagId of unique) {
    database.run('INSERT INTO vt_tag (vt_id, tag_id) VALUES (?, ?)', [vtId, tagId])
  }
  persistDb()
}

// 规范化有效状态：默认有效
function normalizeIsValid(v: number | null | undefined): number {
  return Number(v) === 0 ? 0 : 1
}

// 规范化是否含模特：默认不含
function normalizeHasModel(v: number | null | undefined): number {
  return Number(v) === 1 ? 1 : 0
}

// 列表查询：关键词 + 标签 OR 筛选 + 有效状态
export function listVt(query: ListQuery = {}): VtTemplate[] {
  let sql = 'SELECT * FROM vt_template WHERE 1=1'
  const params: unknown[] = []
  const keyword = query.keyword?.trim()
  if (keyword) {
    sql += ` AND (
      main_prompt LIKE ? OR IFNULL(struct_prompt,'') LIKE ? OR IFNULL(main_prompt_en,'') LIKE ?
      OR IFNULL(struct_prompt_en,'') LIKE ? OR IFNULL(vt_source,'') LIKE ?
      OR IFNULL(source_site,'') LIKE ? OR IFNULL(source_prompt,'') LIKE ?
      OR IFNULL(source_url,'') LIKE ? OR id LIKE ?
      OR id IN (
        SELECT vt_tag.vt_id FROM vt_tag JOIN tag ON tag.id = vt_tag.tag_id WHERE tag.name LIKE ?
      )
    )`
    const like = `%${keyword}%`
    params.push(like, like, like, like, like, like, like, like, like, like)
  }
  if (query.tagIds && query.tagIds.length > 0) {
    const placeholders = query.tagIds.map(() => '?').join(',')
    sql += ` AND id IN (SELECT vt_id FROM vt_tag WHERE tag_id IN (${placeholders}))`
    params.push(...query.tagIds)
  }
  if (query.isValid === 0 || query.isValid === 1) {
    sql += ' AND IFNULL(is_valid, 1) = ?'
    params.push(query.isValid)
  }
  sql += ' ORDER BY create_time DESC, id DESC'
  return attachTags(queryAll<VtRow>(sql, params))
}

// 获取单条
export function getVt(id: string): VtTemplate | null {
  const row = queryOne<VtRow>('SELECT * FROM vt_template WHERE id = ?', [id])
  if (!row) return null
  return attachTags([row])[0]
}

// 创建视频模板
export function createVt(input: VtInput): VtTemplate {
  const main = input.main_prompt?.trim()
  if (!main) throw new Error('VT核心提示词必填')
  const id = nextId('VT')
  const t = nowIso()
  const media = finalizeVtDraftMedia(id, input.demo_video_path, input.source_video_path)
  execRun(
    `INSERT INTO vt_template (
      id, main_prompt, struct_prompt, main_prompt_en, struct_prompt_en,
      demo_video_path, demo_video_width, demo_video_height, demo_video_duration,
      vt_source, source_site, source_prompt, source_url,
      source_video_path, source_video_width, source_video_height, source_video_duration,
      is_valid, has_model, create_time, modify_time
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      main,
      input.struct_prompt || null,
      input.main_prompt_en || null,
      input.struct_prompt_en || null,
      media.demo,
      input.demo_video_width ?? null,
      input.demo_video_height ?? null,
      input.demo_video_duration ?? null,
      input.vt_source || null,
      input.source_site || null,
      input.source_prompt || null,
      input.source_url || null,
      media.source,
      input.source_video_width ?? null,
      input.source_video_height ?? null,
      input.source_video_duration ?? null,
      normalizeIsValid(input.is_valid),
      normalizeHasModel(input.has_model),
      t,
      t
    ]
  )
  setVtTags(id, input.tag_ids)
  return getVt(id)!
}

// 更新视频模板
export function updateVt(id: string, input: VtInput): VtTemplate {
  const existing = getVt(id)
  if (!existing) throw new Error('视频模板不存在')
  const main = input.main_prompt?.trim()
  if (!main) throw new Error('VT核心提示词必填')

  let demoPath =
    input.demo_video_path !== undefined ? input.demo_video_path : existing.demo_video_path
  let sourcePath =
    input.source_video_path !== undefined ? input.source_video_path : existing.source_video_path

  if (input.demo_video_path !== undefined && input.demo_video_path !== existing.demo_video_path) {
    removeMediaFiles(existing.demo_video_path)
    demoPath = input.demo_video_path
      ? finalizeOneVtMedia(id, input.demo_video_path, 'demo')
      : null
  }
  if (
    input.source_video_path !== undefined &&
    input.source_video_path !== existing.source_video_path
  ) {
    removeMediaFiles(existing.source_video_path)
    sourcePath = input.source_video_path
      ? finalizeOneVtMedia(id, input.source_video_path, 'source')
      : null
  }

  const demoW =
    input.demo_video_path !== undefined
      ? input.demo_video_width ?? null
      : existing.demo_video_width
  const demoH =
    input.demo_video_path !== undefined
      ? input.demo_video_height ?? null
      : existing.demo_video_height
  const demoD =
    input.demo_video_path !== undefined
      ? input.demo_video_duration ?? null
      : existing.demo_video_duration
  const sourceW =
    input.source_video_path !== undefined
      ? input.source_video_width ?? null
      : existing.source_video_width
  const sourceH =
    input.source_video_path !== undefined
      ? input.source_video_height ?? null
      : existing.source_video_height
  const sourceD =
    input.source_video_path !== undefined
      ? input.source_video_duration ?? null
      : existing.source_video_duration

  execRun(
    `UPDATE vt_template SET
      main_prompt = ?, struct_prompt = ?, main_prompt_en = ?, struct_prompt_en = ?,
      demo_video_path = ?, demo_video_width = ?, demo_video_height = ?, demo_video_duration = ?,
      vt_source = ?, source_site = ?, source_prompt = ?,
      source_url = ?, source_video_path = ?, source_video_width = ?, source_video_height = ?,
      source_video_duration = ?, is_valid = ?, has_model = ?, modify_time = ?
    WHERE id = ?`,
    [
      main,
      input.struct_prompt ?? null,
      input.main_prompt_en ?? null,
      input.struct_prompt_en ?? null,
      demoPath,
      demoPath ? demoW : null,
      demoPath ? demoH : null,
      demoPath ? demoD : null,
      input.vt_source ?? null,
      input.source_site ?? null,
      input.source_prompt ?? null,
      input.source_url ?? null,
      sourcePath,
      sourcePath ? sourceW : null,
      sourcePath ? sourceH : null,
      sourcePath ? sourceD : null,
      normalizeIsValid(input.is_valid !== undefined ? input.is_valid : existing.is_valid),
      normalizeHasModel(input.has_model !== undefined ? input.has_model : existing.has_model),
      nowIso(),
      id
    ]
  )
  if (input.tag_ids !== undefined) setVtTags(id, input.tag_ids)
  return getVt(id)!
}

// 删除视频模板及媒体
export function removeVt(id: string): void {
  const existing = getVt(id)
  if (!existing) throw new Error('视频模板不存在')
  removeMediaFiles(existing.demo_video_path)
  removeMediaFiles(existing.source_video_path)
  execRun('DELETE FROM vt_tag WHERE vt_id = ?', [id])
  execRun('DELETE FROM vt_template WHERE id = ?', [id])
}
