import initSqlJs, { Database, SqlJsStatic } from 'sql.js'
import { app } from 'electron'
import fs from 'fs'
import path from 'path'

let SQL: SqlJsStatic | null = null
let db: Database | null = null
let dbPathCache = ''

type AppConfig = {
  dataRoot?: string
  rmm_api_base_url?: string
  rmm_api_key?: string
  rmm_public_url_base?: string
}

// 配置文件路径（仅存少量配置，默认仍在 userData）
export function getConfigPath(): string {
  const dir = app.getPath('userData')
  fs.mkdirSync(dir, { recursive: true })
  return path.join(dir, 'config.json')
}

// 读取应用配置
export function readConfig(): AppConfig {
  const p = getConfigPath()
  if (!fs.existsSync(p)) return {}
  try {
    return JSON.parse(fs.readFileSync(p, 'utf-8')) as AppConfig
  } catch {
    return {}
  }
}

// 写入应用配置
export function writeConfig(cfg: AppConfig): void {
  fs.writeFileSync(getConfigPath(), JSON.stringify(cfg, null, 2), 'utf-8')
}

export const DEFAULT_DATA_ROOT = 'D:\\Document\\Documents\\material-manage'

// 解析数据根目录：环境变量 > config.dataRoot > 默认目录
export function getDataRoot(): string {
  const fromEnv = process.env.MATERIAL_DATA_DIR?.trim()
  if (fromEnv) return path.resolve(fromEnv)
  const fromCfg = readConfig().dataRoot?.trim()
  if (fromCfg) return path.resolve(fromCfg)
  return DEFAULT_DATA_ROOT
}

// 获取数据库文件路径
export function getDbPath(): string {
  const dir = path.join(getDataRoot(), 'data')
  fs.mkdirSync(dir, { recursive: true })
  return path.join(dir, 'material.db')
}

// 获取媒体根目录
export function getMediaRoot(): string {
  const dir = path.join(getDataRoot(), 'media')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

// 设置自定义数据根目录，可选迁移现有 data/media
export function setDataRoot(newRoot: string, migrate = true): { dataRoot: string } {
  const resolved = path.resolve(newRoot.trim())
  if (!resolved) throw new Error('路径无效')
  fs.mkdirSync(resolved, { recursive: true })

  const oldRoot = getDataRoot()
  if (migrate && path.resolve(oldRoot) !== resolved) {
    const pairs = [
      [path.join(oldRoot, 'data'), path.join(resolved, 'data')],
      [path.join(oldRoot, 'media'), path.join(resolved, 'media')]
    ] as const
    for (const [from, to] of pairs) {
      if (!fs.existsSync(from)) continue
      const destEmpty =
        !fs.existsSync(to) || fs.readdirSync(to).length === 0
      if (destEmpty) {
        fs.cpSync(from, to, { recursive: true })
      }
    }
  }

  const cfg = readConfig()
  cfg.dataRoot = resolved
  writeConfig(cfg)
  return { dataRoot: resolved }
}

// 恢复为默认数据目录
export function resetDataRoot(): { dataRoot: string } {
  const cfg = readConfig()
  delete cfg.dataRoot
  writeConfig(cfg)
  return { dataRoot: DEFAULT_DATA_ROOT }
}

// 持久化数据库到磁盘
export function persistDb(): void {
  if (!db || !dbPathCache) return
  const data = db.export()
  fs.writeFileSync(dbPathCache, Buffer.from(data))
}

// 执行写操作后保存
export function runWrite(fn: () => void): void {
  fn()
  persistDb()
}

// 查询多行并映射为对象数组
export function queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): T[] {
  const stmt = getDb().prepare(sql)
  stmt.bind(params as never[])
  const rows: T[] = []
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T)
  }
  stmt.free()
  return rows
}

// 查询单行
export function queryOne<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): T | undefined {
  return queryAll<T>(sql, params)[0]
}

// 执行写 SQL
export function execRun(sql: string, params: unknown[] = []): void {
  const stmt = getDb().prepare(sql)
  stmt.run(params as never[])
  stmt.free()
  persistDb()
}

// 初始化 sql.js 与表结构
export async function initDatabase(): Promise<Database> {
  if (db) return db
  const wasmPath = path.join(
    app.getAppPath(),
    'node_modules',
    'sql.js',
    'dist',
    'sql-wasm.wasm'
  )
  // 开发态与打包态的 wasm 路径兼容
  const candidates = [
    wasmPath,
    path.join(__dirname, '../../node_modules/sql.js/dist/sql-wasm.wasm'),
    path.join(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm')
  ]
  const locateFile = (file: string): string => {
    if (file.endsWith('.wasm')) {
      for (const c of candidates) {
        if (fs.existsSync(c)) return c
      }
    }
    return file
  }

  SQL = await initSqlJs({ locateFile })
  openDatabaseAtCurrentPath()
  return db!
}

// 打开当前数据根目录下的数据库并确保表结构
function openDatabaseAtCurrentPath(): void {
  if (!SQL) throw new Error('sql.js 未初始化')
  dbPathCache = getDbPath()
  if (fs.existsSync(dbPathCache)) {
    const buf = fs.readFileSync(dbPathCache)
    db = new SQL.Database(buf)
  } else {
    db = new SQL.Database()
  }
  ensureSchema(db)
  persistDb()
}

// 切换目录后热切换数据库，无需重启进程
export function reopenDatabase(): void {
  persistDb()
  if (db) {
    db.close()
    db = null
  }
  openDatabaseAtCurrentPath()
}

// 创建表结构与编号序列
function ensureSchema(database: Database): void {
  database.run(`
    CREATE TABLE IF NOT EXISTS tag (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      parent_id TEXT,
      create_time TEXT NOT NULL,
      modify_time TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vt_template (
      id TEXT PRIMARY KEY,
      main_prompt TEXT NOT NULL,
      struct_prompt TEXT,
      main_prompt_en TEXT,
      struct_prompt_en TEXT,
      demo_video_path TEXT,
      vt_source TEXT,
      source_site TEXT,
      source_prompt TEXT,
      source_url TEXT,
      source_video_path TEXT,
      create_time TEXT NOT NULL,
      modify_time TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS model_material (
      id TEXT PRIMARY KEY,
      model_desc TEXT NOT NULL,
      model_prompt TEXT,
      model_comment TEXT,
      full_shot_path TEXT,
      half_shot_path TEXT,
      head_shot_path TEXT,
      multi_views_shot TEXT,
      head_magic_shot_path TEXT,
      multi_views_magic_shot TEXT,
      create_time TEXT NOT NULL,
      modify_time TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vt_tag (
      vt_id TEXT NOT NULL,
      tag_id TEXT NOT NULL,
      PRIMARY KEY (vt_id, tag_id)
    );

    CREATE TABLE IF NOT EXISTS mm_tag (
      mm_id TEXT NOT NULL,
      tag_id TEXT NOT NULL,
      PRIMARY KEY (mm_id, tag_id)
    );

    CREATE TABLE IF NOT EXISTS product_material (
      id TEXT PRIMARY KEY,
      sku_name TEXT NOT NULL,
      sku_sellpoint TEXT,
      sku_user TEXT,
      sku_space TEXT,
      sku_material TEXT,
      sku_full_path TEXT,
      sku_log_path TEXT,
      sku_material_path TEXT,
      sku_single_path_1 TEXT,
      sku_single_path_2 TEXT,
      sku_single_path_3 TEXT,
      sku_single_path_4 TEXT,
      sku_single_path_5 TEXT,
      sku_single_path_6 TEXT,
      sku_single_path_7 TEXT,
      sku_single_path_8 TEXT,
      comment TEXT,
      create_time TEXT NOT NULL,
      modify_time TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pd_tag (
      pd_id TEXT NOT NULL,
      tag_id TEXT NOT NULL,
      PRIMARY KEY (pd_id, tag_id)
    );

    CREATE TABLE IF NOT EXISTS id_seq (
      prefix TEXT PRIMARY KEY,
      next_num INTEGER NOT NULL
    );
  `)

  database.run(`INSERT OR IGNORE INTO id_seq (prefix, next_num) VALUES ('VT', 1)`)
  database.run(`INSERT OR IGNORE INTO id_seq (prefix, next_num) VALUES ('MM', 1)`)
  database.run(`INSERT OR IGNORE INTO id_seq (prefix, next_num) VALUES ('TG', 1)`)
  database.run(`INSERT OR IGNORE INTO id_seq (prefix, next_num) VALUES ('SKU', 1)`)
  database.run(`INSERT OR IGNORE INTO id_seq (prefix, next_num) VALUES ('RMM', 1)`)
  database.run(`INSERT OR IGNORE INTO id_seq (prefix, next_num) VALUES ('RMMG', 1)`)
  database.run(`INSERT OR IGNORE INTO id_seq (prefix, next_num) VALUES ('SS', 1)`)
  database.run(`INSERT OR IGNORE INTO id_seq (prefix, next_num) VALUES ('HK', 1)`)

  migrateVtVideoMeta(database)
  migrateMmMeta(database)
  migrateRmmTables(database)
  migratePromptTables(database)
}

// 为 VT 表补充视频分辨率与时长字段
function migrateVtVideoMeta(database: Database): void {
  const stmt = database.prepare('PRAGMA table_info(vt_template)')
  const names = new Set<string>()
  while (stmt.step()) {
    const row = stmt.getAsObject() as { name: string }
    names.add(row.name)
  }
  stmt.free()
  if (!names.has('demo_video_width')) database.run('ALTER TABLE vt_template ADD COLUMN demo_video_width INTEGER')
  if (!names.has('demo_video_height')) database.run('ALTER TABLE vt_template ADD COLUMN demo_video_height INTEGER')
  if (!names.has('demo_video_duration')) database.run('ALTER TABLE vt_template ADD COLUMN demo_video_duration REAL')
  if (!names.has('source_video_width')) database.run('ALTER TABLE vt_template ADD COLUMN source_video_width INTEGER')
  if (!names.has('source_video_height')) database.run('ALTER TABLE vt_template ADD COLUMN source_video_height INTEGER')
  if (!names.has('source_video_duration')) database.run('ALTER TABLE vt_template ADD COLUMN source_video_duration REAL')
  if (!names.has('is_valid')) {
    database.run('ALTER TABLE vt_template ADD COLUMN is_valid INTEGER DEFAULT 1')
    database.run('UPDATE vt_template SET is_valid = 1 WHERE is_valid IS NULL')
  }
  if (!names.has('has_model')) {
    database.run('ALTER TABLE vt_template ADD COLUMN has_model INTEGER DEFAULT 0')
    database.run('UPDATE vt_template SET has_model = 0 WHERE has_model IS NULL')
  }
}

// 为 MM 表补充字段
function migrateMmMeta(database: Database): void {
  const stmt = database.prepare('PRAGMA table_info(model_material)')
  const names = new Set<string>()
  while (stmt.step()) {
    const row = stmt.getAsObject() as { name: string }
    names.add(row.name)
  }
  stmt.free()
  if (!names.has('multi_views_magic_shot')) {
    database.run('ALTER TABLE model_material ADD COLUMN multi_views_magic_shot TEXT')
  }
}

// 创建 RMM 相关表
function migrateRmmTables(database: Database): void {
  database.run(`
    CREATE TABLE IF NOT EXISTS rmm_group (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      group_type TEXT,
      remote_group_local_id INTEGER,
      remote_group_id TEXT,
      remote_group_status INTEGER,
      sync_status TEXT NOT NULL DEFAULT 'pending',
      sync_error TEXT,
      last_sync_time TEXT,
      create_time TEXT NOT NULL,
      modify_time TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rmm_material (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      model_desc TEXT NOT NULL,
      model_prompt TEXT,
      model_comment TEXT,
      half_shot_path TEXT,
      multi_views_shot TEXT,
      public_url TEXT,
      remote_asset_local_id INTEGER,
      remote_asset_id TEXT,
      remote_asset_status INTEGER,
      vendor_status TEXT,
      error_msg TEXT,
      vendor_url TEXT,
      vendor_url_fetched_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'none',
      sync_error TEXT,
      last_sync_time TEXT,
      create_time TEXT NOT NULL,
      modify_time TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rmm_tag (
      rmm_id TEXT NOT NULL,
      tag_id TEXT NOT NULL,
      PRIMARY KEY (rmm_id, tag_id)
    );
  `)
}

// 读取 RMM 远程配置
export function getRmmConfig(): {
  rmm_api_base_url: string
  rmm_api_key: string
  rmm_public_url_base: string
} {
  const cfg = readConfig()
  return {
    rmm_api_base_url: cfg.rmm_api_base_url?.trim() || '',
    rmm_api_key: cfg.rmm_api_key?.trim() || '',
    rmm_public_url_base: cfg.rmm_public_url_base?.trim().replace(/\/+$/, '') || ''
  }
}

// 保存 RMM 远程配置
export function setRmmConfig(input: {
  rmm_api_base_url?: string
  rmm_api_key?: string
  rmm_public_url_base?: string
}): {
  rmm_api_base_url: string
  rmm_api_key: string
  rmm_public_url_base: string
} {
  const cfg = readConfig()
  if (input.rmm_api_base_url !== undefined) {
    cfg.rmm_api_base_url = input.rmm_api_base_url.trim()
  }
  if (input.rmm_api_key !== undefined) {
    cfg.rmm_api_key = input.rmm_api_key.trim()
  }
  if (input.rmm_public_url_base !== undefined) {
    cfg.rmm_public_url_base = input.rmm_public_url_base.trim().replace(/\/+$/, '')
  }
  writeConfig(cfg)
  return getRmmConfig()
}

// 将本地媒体相对路径转为公网 URL（需配置 rmm_public_url_base）
export function toPublicMediaUrl(relativePath: string): string {
  const base = getRmmConfig().rmm_public_url_base
  if (!base) {
    throw new Error('请先在设置中配置 RMM 公网 URL 前缀')
  }
  const rel = relativePath.replace(/^[/\\]+/, '').replace(/\\/g, '/')
  return `${base}/${rel}`
}

// 获取数据库实例
export function getDb(): Database {
  if (!db) throw new Error('数据库未初始化')
  return db
}

// 创建风格库、勾子库表
function migratePromptTables(database: Database): void {
  database.run(`
    CREATE TABLE IF NOT EXISTS ss_style (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      main_prompt TEXT NOT NULL,
      struct_prompt TEXT,
      main_prompt_en TEXT,
      struct_prompt_en TEXT,
      demo_video_path TEXT,
      demo_pic_path TEXT,
      is_valid INTEGER DEFAULT 1,
      create_time TEXT NOT NULL,
      modify_time TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ss_tag (
      ss_id TEXT NOT NULL,
      tag_id TEXT NOT NULL,
      PRIMARY KEY (ss_id, tag_id)
    );

    CREATE TABLE IF NOT EXISTS hk_hook (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      main_prompt TEXT NOT NULL,
      struct_prompt TEXT,
      main_prompt_en TEXT,
      struct_prompt_en TEXT,
      demo_video_path TEXT,
      demo_pic_path TEXT,
      is_valid INTEGER DEFAULT 1,
      create_time TEXT NOT NULL,
      modify_time TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hk_tag (
      hk_id TEXT NOT NULL,
      tag_id TEXT NOT NULL,
      PRIMARY KEY (hk_id, tag_id)
    );
  `)
  ensurePromptColumns(database, 'ss_style')
  ensurePromptColumns(database, 'hk_hook')
}

// 为已有风格/勾子表补充名称和描述
function ensurePromptColumns(database: Database, table: string): void {
  const stmt = database.prepare(`PRAGMA table_info(${table})`)
  const names = new Set<string>()
  while (stmt.step()) {
    const row = stmt.getAsObject() as { name: string }
    names.add(row.name)
  }
  stmt.free()
  if (!names.has('name')) database.run(`ALTER TABLE ${table} ADD COLUMN name TEXT`)
  if (!names.has('description')) database.run(`ALTER TABLE ${table} ADD COLUMN description TEXT`)
}

// 生成前缀编号，如 VT00001
export function nextId(prefix: 'VT' | 'MM' | 'TG' | 'SKU' | 'RMM' | 'RMMG' | 'SS' | 'HK'): string {
  const row = queryOne<{ next_num: number }>('SELECT next_num FROM id_seq WHERE prefix = ?', [
    prefix
  ])
  if (!row) throw new Error('编号序列不存在')
  const id = `${prefix}${String(row.next_num).padStart(5, '0')}`
  execRun('UPDATE id_seq SET next_num = next_num + 1 WHERE prefix = ?', [prefix])
  return id
}

// 当前 ISO 时间字符串
export function nowIso(): string {
  return new Date().toISOString()
}

// 将相对媒体路径转为绝对路径
export function toAbsMediaPath(relativePath: string | null | undefined): string | null {
  if (!relativePath) return null
  return path.join(getMediaRoot(), relativePath)
}

// 删除相对路径对应的媒体文件（支持逗号分隔多文件）
export function removeMediaFiles(relativePath: string | null | undefined): void {
  if (!relativePath) return
  const parts = relativePath
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
  for (const rel of parts) {
    const abs = toAbsMediaPath(rel)
    if (abs && fs.existsSync(abs)) {
      try {
        fs.unlinkSync(abs)
      } catch {
        // ignore
      }
    }
  }
}
