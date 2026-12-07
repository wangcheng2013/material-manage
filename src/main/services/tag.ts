import { execRun, queryAll, queryOne, nextId, nowIso } from '../db'
import type { Tag, TagInput, TagTreeNode, TagVtStat } from '../../shared/types'

// 按创建时间倒序比较
function compareCreateDesc(a: { create_time: string; id: string }, b: { create_time: string; id: string }): number {
  const t = b.create_time.localeCompare(a.create_time)
  return t !== 0 ? t : b.id.localeCompare(a.id)
}

// 递归排序树节点
function sortTree(nodes: TagTreeNode[]): TagTreeNode[] {
  return nodes
    .map((n) => ({ ...n, children: sortTree(n.children) }))
    .sort(compareCreateDesc)
}

// 将扁平标签列表转为树
function buildTree(rows: Tag[]): TagTreeNode[] {
  const map = new Map<string, TagTreeNode>()
  for (const row of rows) {
    map.set(row.id, { ...row, children: [] })
  }
  const roots: TagTreeNode[] = []
  for (const node of map.values()) {
    if (node.parent_id && map.has(node.parent_id)) {
      map.get(node.parent_id)!.children.push(node)
    } else {
      roots.push(node)
    }
  }
  return sortTree(roots)
}

// 列出全部标签（扁平，按创建时间倒序）
export function listTags(): Tag[] {
  return queryAll<Tag>('SELECT * FROM tag ORDER BY create_time DESC, id DESC')
}

// 列出标签树
export function listTagTree(): TagTreeNode[] {
  return buildTree(listTags())
}

// 创建标签
export function createTag(input: TagInput): Tag {
  const name = input.name.trim()
  if (!name) throw new Error('标签名字不能为空')
  const dup = queryOne('SELECT id FROM tag WHERE name = ?', [name])
  if (dup) throw new Error('标签名字已存在')
  const id = nextId('TG')
  const t = nowIso()
  const parent_id = input.parent_id || null
  if (parent_id) {
    const parent = queryOne('SELECT id FROM tag WHERE id = ?', [parent_id])
    if (!parent) throw new Error('上级标签不存在')
  }
  execRun(
    'INSERT INTO tag (id, name, parent_id, create_time, modify_time) VALUES (?, ?, ?, ?, ?)',
    [id, name, parent_id, t, t]
  )
  return queryOne<Tag>('SELECT * FROM tag WHERE id = ?', [id])!
}

// 更新标签
export function updateTag(id: string, input: TagInput): Tag {
  const existing = queryOne<Tag>('SELECT * FROM tag WHERE id = ?', [id])
  if (!existing) throw new Error('标签不存在')
  const name = input.name.trim()
  if (!name) throw new Error('标签名字不能为空')
  const parent_id = input.parent_id === undefined ? existing.parent_id : input.parent_id || null
  if (parent_id === id) throw new Error('不能将自己设为上级标签')
  const nameDup = queryOne('SELECT id FROM tag WHERE name = ? AND id != ?', [name, id])
  if (nameDup) throw new Error('标签名字已存在')
  if (parent_id) {
    const parent = queryOne('SELECT id FROM tag WHERE id = ?', [parent_id])
    if (!parent) throw new Error('上级标签不存在')
    const kids = queryAll<{ id: string; parent_id: string | null }>('SELECT id, parent_id FROM tag')
    const childSet = new Set<string>()
    const walk = (pid: string): void => {
      for (const k of kids) {
        if (k.parent_id === pid) {
          childSet.add(k.id)
          walk(k.id)
        }
      }
    }
    walk(id)
    if (childSet.has(parent_id)) throw new Error('不能将上级设为自身的子标签')
  }
  execRun('UPDATE tag SET name = ?, parent_id = ?, modify_time = ? WHERE id = ?', [
    name,
    parent_id,
    nowIso(),
    id
  ])
  return queryOne<Tag>('SELECT * FROM tag WHERE id = ?', [id])!
}

// 删除标签（有子标签则拒绝）
export function removeTag(id: string): void {
  const child = queryOne('SELECT id FROM tag WHERE parent_id = ? LIMIT 1', [id])
  if (child) throw new Error('请先删除子标签')
  const usedVt = queryOne('SELECT vt_id FROM vt_tag WHERE tag_id = ? LIMIT 1', [id])
  const usedMm = queryOne('SELECT mm_id FROM mm_tag WHERE tag_id = ? LIMIT 1', [id])
  const usedPd = queryOne('SELECT pd_id FROM pd_tag WHERE tag_id = ? LIMIT 1', [id])
  const usedRmm = queryOne('SELECT rmm_id FROM rmm_tag WHERE tag_id = ? LIMIT 1', [id])
  const usedSs = queryOne('SELECT ss_id FROM ss_tag WHERE tag_id = ? LIMIT 1', [id])
  const usedHk = queryOne('SELECT hk_id FROM hk_tag WHERE tag_id = ? LIMIT 1', [id])
  if (usedVt || usedMm || usedPd || usedRmm || usedSs || usedHk) throw new Error('标签已被素材引用，无法删除')
  const existing = queryOne('SELECT id FROM tag WHERE id = ?', [id])
  if (!existing) throw new Error('标签不存在')
  execRun('DELETE FROM tag WHERE id = ?', [id])
}

// 统计每个标签对应的视频模板数量
export function listTagVtStats(): TagVtStat[] {
  const rows = queryAll<{
    tag_id: string
    tag_name: string
    parent_id: string | null
    vt_count: number
  }>(
    `SELECT
      tag.id as tag_id,
      tag.name as tag_name,
      tag.parent_id as parent_id,
      COUNT(vt_tag.vt_id) as vt_count
    FROM tag
    LEFT JOIN vt_tag ON vt_tag.tag_id = tag.id
    GROUP BY tag.id, tag.name, tag.parent_id
    ORDER BY vt_count DESC, tag.name ASC`
  )
  return rows.map((r) => ({
    tag_id: r.tag_id,
    tag_name: r.tag_name,
    parent_id: r.parent_id,
    vt_count: Number(r.vt_count) || 0
  }))
}
