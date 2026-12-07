# 素材管理系统

基于 Electron 的本地素材管理桌面应用，支持视频模板（VT）、模特素材（MM）、商品素材（SKU）、标签（TAG）的增删改查，媒体文件复制入库，以及标签筛选与关键词搜索。

技术栈：Electron + React + Ant Design + sql.js（SQLite，无需原生编译）。

## 环境要求

- Node.js 18+
- Windows / macOS / Linux

若 Electron 下载较慢（国内），可先设置镜像再安装：

```bash
# PowerShell
$env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
npm install
```

## 安装与启动

```bash
npm install
npm run dev
```

## 打包

```powershell
$env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
$env:ELECTRON_BUILDER_BINARIES_MIRROR = 'https://npmmirror.com/mirrors/electron-builder-binaries/'
npm run dist:win
```

产物在 `dist/`：

- `素材管理系统 Setup 1.0.0.exe` — 安装包
- `素材管理系统-1.0.0-portable.exe` — 免安装绿色版
- `win-unpacked/素材管理系统.exe` — 解压即用目录

## 数据位置

默认数据根目录：`D:\Document\Documents\material-manage`

- `data/material.db` — 数据库
- `media/` — 媒体文件

可在应用内 **「数据目录」** 页面改到其他位置。切换时可勾选迁移现有数据。  
C 盘仅保留很小的 `config.json`（在 `%APPDATA%/material-manage/`），用于记住非默认路径。

也可启动前设置环境变量（优先级最高）：

```powershell
$env:MATERIAL_DATA_DIR = 'E:\other-path'
npm run dev
```

## 本地 HTTP API

应用启动后（需桌面程序在运行），会在本机监听 API（默认端口 `18765`，可被占用时自动顺延）：

```text
GET http://127.0.0.1:18765/api/health
GET http://127.0.0.1:18765/api/vt/VT00001
GET http://127.0.0.1:18765/api/vt?id=VT00001
GET http://127.0.0.1:18765/api/mm/MM00001
GET http://127.0.0.1:18765/api/sku/SKU00001
GET http://127.0.0.1:18765/api/sku?id=SKU00001
```

成功示例：

```json
{
  "ok": true,
  "data": {
    "id": "VT00001",
    "main_prompt": "...",
    "demo_video_path": "vt/VT00001_demo_1712345678901.mp4",
    "demo_video_path_abs": "D:\\...\\vt\\VT00001_demo_1712345678901.mp4",
    "demo_video_width": 1080,
    "demo_video_height": 1920,
    "demo_video_duration": 8.5,
    "source_video_path": null,
    "source_video_path_abs": null,
    "source_video_width": null,
    "source_video_height": null,
    "source_video_duration": null,
    "is_valid": 1,
    "has_model": 0
  }
}
```

分辨率字段：`demo_video_width` / `demo_video_height`、`source_video_width` / `source_video_height`（由视频解析写入，无视频时为 `null`）。
时长字段：`demo_video_duration` / `source_video_duration`（单位秒，由视频解析写入，无视频时为 `null`）。
状态字段：`is_valid`（`1` 有效 / `0` 无效，默认 `1`）。
含模特字段：`has_model`（`1` 含模特 / `0` 不含，默认 `0`）。

模特 API（`GET /api/mm/MM00001`）：图片字段均为单图相对路径，对应 `*_abs` 为绝对路径（含 `multi_views_shot`、`multi_views_magic_shot`）。

可在「数据目录」页查看当前 API 地址。环境变量 `MATERIAL_API_PORT` 可指定端口。

## 导出到 AItemplate

将视频模板导出为 AItemplate 所需的 JSON + 视频文件：

```powershell
npm run export:aitemplate
```

默认输出：

- JSON：`D:\Code\AItemplate\public\data\templates.json`
- 视频：`D:\Code\AItemplate\vtemplates\`

命名规则：`品类编号_品类英文名_模板编号_视频序号.ext`  
（品类编号/英文名来自 `AItemplate/public/data/categories.json`；示例视频序号 1，来源视频序号 2）

字段映射：`prompt` ← `main_prompt`；`categoryId` ← 匹配到的标签 TG 编号。

可用环境变量覆盖路径：`MATERIAL_DATA_DIR`、`AITEMPLATE_JSON`、`AITEMPLATE_VIDEOS`、`AITEMPLATE_CATEGORIES`

## 导出到灵境

将视频模板的示例视频和提示词导出到灵境目录：

```powershell
npm run export:lingjing
```

默认输出：`D:\Document\Vedios\Brandon\202610199灵境创意`

- 示例视频：`video/`（文件名为模板编号，如 `video/VT00001.mp4`）
- 表格：`lingjing.xls`

四列依次为：视频模板 id、创意提示词、引导提示词、视频相对路径。没有示例视频的模板会跳过。

可用环境变量覆盖输出目录：`LINGJING_OUT`。数据目录同样读取 `MATERIAL_DATA_DIR`。


