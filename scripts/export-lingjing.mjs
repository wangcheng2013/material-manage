/**
 * 导出视频模板到灵境目录
 *
 * 输出：
 * - {LINGJING_OUT}/video/  示例视频，文件名为模板编号
 * - {LINGJING_OUT}/lingjing.xls  四列：id、创意提示词、引导提示词、相对路径
 *
 * 用法：
 *   npm run export:lingjing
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
const DEFAULT_OUT = 'D:\\Document\\Vedios\\Brandon\\202610199灵境创意'

// 解析素材库数据根目录
function resolveDataRoot() {
  if (process.env.MATERIAL_DATA_DIR?.trim()) {
    return path.resolve(process.env.MATERIAL_DATA_DIR.trim())
  }
  const cfg = path.join(process.env.APPDATA || '', 'material-manage', 'config.json')
  if (fs.existsSync(cfg)) {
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
function queryAll(db, sql) {
  const stmt = db.prepare(sql)
  const rows = []
  while (stmt.step()) rows.push(stmt.getAsObject())
  stmt.free()
  return rows
}

// 转义 Excel XML 文本
function xmlText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// 写成 Excel 可打开的 XML 表格
function writeXls(filePath, rows) {
  const header = ['视频模板id', '创意提示词', '引导提示词', '视频相对路径']
  const all = [header, ...rows]
  const body = all
    .map(
      (cols) =>
        `<Row>${cols.map((c) => `<Cell><Data ss:Type="String">${xmlText(c)}</Data></Cell>`).join('')}</Row>`
    )
    .join('')
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="灵境">
<Table>${body}</Table>
</Worksheet>
</Workbook>`
  fs.writeFileSync(filePath, xml, 'utf-8')
}

// 主流程
async function main() {
  const dataRoot = resolveDataRoot()
  const dbPath = path.join(dataRoot, 'data', 'material.db')
  const mediaRoot = path.join(dataRoot, 'media')
  const outRoot = process.env.LINGJING_OUT?.trim()
    ? path.resolve(process.env.LINGJING_OUT.trim())
    : DEFAULT_OUT
  const videoDir = path.join(outRoot, 'video')

  if (!fs.existsSync(dbPath)) throw new Error(`数据库不存在：${dbPath}`)

  console.log(`[export] db    = ${dbPath}`)
  console.log(`[export] out   = ${outRoot}`)

  const wasmPath = path.join(ROOT, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm')
  const SQL = await initSqlJs({
    locateFile: (file) => (file.endsWith('.wasm') ? wasmPath : file)
  })
  const db = new SQL.Database(fs.readFileSync(dbPath))
  const rows = queryAll(db, `SELECT * FROM vt_template ORDER BY id ASC`)
  db.close()

  fs.mkdirSync(videoDir, { recursive: true })
  for (const name of fs.readdirSync(videoDir)) {
    const p = path.join(videoDir, name)
    if (fs.statSync(p).isFile()) fs.unlinkSync(p)
  }

  const sheet = []
  let copied = 0
  let skipped = 0

  for (const vt of rows) {
    const rel = vt.demo_video_path ? String(vt.demo_video_path) : ''
    if (!rel) {
      skipped += 1
      console.warn(`[skip] ${vt.id} 无示例视频`)
      continue
    }
    const srcAbs = path.join(mediaRoot, rel)
    if (!fs.existsSync(srcAbs)) {
      skipped += 1
      console.warn(`[miss] ${vt.id} 找不到文件：${srcAbs}`)
      continue
    }
    const ext = path.extname(srcAbs) || '.mp4'
    const fileName = `${vt.id}${ext}`
    fs.copyFileSync(srcAbs, path.join(videoDir, fileName))
    copied += 1
    const relOut = `video/${fileName}`
    sheet.push([vt.id, vt.main_prompt || '', vt.struct_prompt || '', relOut])
  }

  const xlsPath = path.join(outRoot, 'lingjing.xls')
  writeXls(xlsPath, sheet)
  console.log(`[done] videos = ${copied}, skipped = ${skipped}`)
  console.log(`[done] wrote ${xlsPath}`)
}

main().catch((err) => {
  console.error('[export] failed:', err)
  process.exit(1)
})
