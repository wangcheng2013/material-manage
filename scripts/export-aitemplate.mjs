/**
 * 导出视频模板到 AItemplate
 *
 * 输出：
 * - D:\Code\AItemplate\public\data\templates.json
 * - D:\Code\AItemplate\vtemplates\  （命名：品类编号_品类英文名_模板编号_视频序号.ext）
 *
 * 字段映射：
 * - template.prompt  <- VT.main_prompt
 * - template.categoryId <- 匹配 categories.json 的标签 TG 编号
 * - videos[0] 示例视频（序号 1），videos[1] 来源视频（序号 2）
 *
 * 用法：
 *   npm run export:aitemplate
 *   node scripts/export-aitemplate.mjs
 */

import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'

const require = createRequire(import.meta.url)
const initSqlJs = require('sql.js')

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

const DEFAULT_DATA_ROOT = 'D:\\Document\\Documents\\material-manage'
const DEFAULT_OUT_JSON = 'D:\\Code\\AItemplate\\public\\data\\templates.json'
const DEFAULT_OUT_VIDEOS = 'D:\\Code\\AItemplate\\vtemplates'
const DEFAULT_CATEGORIES = 'D:\\Code\\AItemplate\\public\\data\\categories.json'

// 解析素材库数据根目录
function resolveDataRoot() {
  if (process.env.MATERIAL_DATA_DIR?.trim()) {
    return path.resolve(process.env.MATERIAL_DATA_DIR.trim())
  }
  const cfgCandidates = [
    path.join(process.env.APPDATA || '', 'material-manage', 'config.json'),
    path.join(DEFAULT_DATA_ROOT, 'config.json')
  ]
  for (const cfg of cfgCandidates) {
    if (!cfg || !fs.existsSync(cfg)) continue
    try {
      const data = JSON.parse(fs.readFileSync(cfg, 'utf-8'))
      if (data.dataRoot) return path.resolve(data.dataRoot)
    } catch {
      // ignore
    }
  }
  return DEFAULT_DATA_ROOT
}

// 读取 sqlite 全部行
function queryAll(db, sql, params = []) {
  const stmt = db.prepare(sql)
  stmt.bind(params)
  const rows = []
  while (stmt.step()) rows.push(stmt.getAsObject())
  stmt.free()
  return rows
}

// 加载品类叶子映射：TG id -> { parentId, name, nameEn }
function loadCategoryLeaves(categoriesPath) {
  const raw = JSON.parse(fs.readFileSync(categoriesPath, 'utf-8'))
  const map = new Map()
  for (const parent of raw.categories || []) {
    for (const child of parent.children || []) {
      map.set(child.id, {
        parentId: String(parent.id),
        name: child.name,
        nameEn: child.nameEn || 'other'
      })
    }
  }
  return map
}

// 为 VT 选择品类：优先匹配 categories 中的标签
function pickCategory(tagIds, tagNames, leafMap) {
  for (const id of tagIds) {
    if (leafMap.has(id)) {
      return { categoryId: id, ...leafMap.get(id) }
    }
  }
  return {
    categoryId: tagIds[0] || 'uncategorized',
    parentId: '0',
    name: tagNames[0] || '未分类',
    nameEn: 'other'
  }
}

// 复制文件到目标
function copyFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.copyFileSync(src, dest)
}

// 主流程
async function main() {
  const dataRoot = resolveDataRoot()
  const dbPath = path.join(dataRoot, 'data', 'material.db')
  const mediaRoot = path.join(dataRoot, 'media')
  const outJson = process.env.AITEMPLATE_JSON || DEFAULT_OUT_JSON
  const outVideos = process.env.AITEMPLATE_VIDEOS || DEFAULT_OUT_VIDEOS
  const categoriesPath = process.env.AITEMPLATE_CATEGORIES || DEFAULT_CATEGORIES

  if (!fs.existsSync(dbPath)) {
    throw new Error(`数据库不存在：${dbPath}`)
  }
  if (!fs.existsSync(categoriesPath)) {
    throw new Error(`品类文件不存在：${categoriesPath}`)
  }

  console.log(`[export] dataRoot = ${dataRoot}`)
  console.log(`[export] db       = ${dbPath}`)
  console.log(`[export] media    = ${mediaRoot}`)
  console.log(`[export] json     = ${outJson}`)
  console.log(`[export] videos   = ${outVideos}`)

  const wasmPath = path.join(ROOT, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm')
  const SQL = await initSqlJs({
    locateFile: (file) => (file.endsWith('.wasm') ? wasmPath : file)
  })
  const db = new SQL.Database(fs.readFileSync(dbPath))

  const leafMap = loadCategoryLeaves(categoriesPath)

  const vtRows = queryAll(
    db,
    `SELECT * FROM vt_template ORDER BY create_time ASC, id ASC`
  )

  // 附加标签
  const links = queryAll(
    db,
    `SELECT vt_tag.vt_id as vt_id, tag.id as tag_id, tag.name as tag_name
     FROM vt_tag JOIN tag ON tag.id = vt_tag.tag_id`
  )
  const tagMap = new Map()
  for (const link of links) {
    if (!tagMap.has(link.vt_id)) tagMap.set(link.vt_id, { ids: [], names: [] })
    const item = tagMap.get(link.vt_id)
    item.ids.push(link.tag_id)
    item.names.push(link.tag_name)
  }

  // 清空并重建视频输出目录
  fs.mkdirSync(outVideos, { recursive: true })
  for (const name of fs.readdirSync(outVideos)) {
    const p = path.join(outVideos, name)
    if (fs.statSync(p).isFile()) fs.unlinkSync(p)
  }

  // 按品类分组计数（模板编号）
  const counters = new Map()
  const templates = []
  let copied = 0
  let skipped = 0

  for (const vt of vtRows) {
    const tags = tagMap.get(vt.id) || { ids: [], names: [] }
    const cat = pickCategory(tags.ids, tags.names, leafMap)

    const demoRel = vt.demo_video_path || null
    const sourceRel = vt.source_video_path || null
    if (!demoRel && !sourceRel) {
      skipped += 1
      console.warn(`[skip] ${vt.id} 无示例/来源视频`)
      continue
    }

    const key = cat.categoryId
    const nextIndex = (counters.get(key) || 0) + 1
    counters.set(key, nextIndex)

    const videos = []
    const videoEntries = []
    if (demoRel) videoEntries.push({ rel: demoRel, sort: 1, label: '示例视频' })
    if (sourceRel) videoEntries.push({ rel: sourceRel, sort: 2, label: '来源视频' })

    for (const entry of videoEntries) {
      const srcAbs = path.join(mediaRoot, entry.rel)
      if (!fs.existsSync(srcAbs)) {
        console.warn(`[miss] ${vt.id} 找不到文件：${srcAbs}`)
        continue
      }
      const ext = path.extname(srcAbs) || '.mp4'
      // 品类编号_品类英文名_模板编号_视频序号.ext
      const fileName = `${cat.parentId}_${cat.nameEn}_${nextIndex}_${entry.sort}${ext}`
      const destAbs = path.join(outVideos, fileName)
      copyFile(srcAbs, destAbs)
      copied += 1
      videos.push({
        id: String(entry.sort),
        path: fileName,
        label: entry.label,
        prompt: null,
        sort: entry.sort
      })
    }

    if (videos.length === 0) {
      skipped += 1
      continue
    }

    templates.push({
      id: String(nextIndex),
      categoryId: cat.categoryId,
      name: `${cat.name}模板 ${nextIndex}`,
      description: (vt.struct_prompt && String(vt.struct_prompt).trim()) || null,
      prompt: vt.main_prompt || null,
      sort: nextIndex,
      videos,
      // 便于溯源，AItemplate 可忽略未知字段
      sourceVtId: vt.id
    })
  }

  db.close()

  fs.mkdirSync(path.dirname(outJson), { recursive: true })
  const payload = { templates }
  fs.writeFileSync(outJson, JSON.stringify(payload, null, 2), 'utf-8')

  console.log(`[done] templates = ${templates.length}`)
  console.log(`[done] videos copied = ${copied}`)
  console.log(`[done] skipped = ${skipped}`)
  console.log(`[done] wrote ${outJson}`)
}

main().catch((err) => {
  console.error('[export] failed:', err)
  process.exit(1)
})
