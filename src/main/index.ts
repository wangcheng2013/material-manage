import { app, BrowserWindow, Menu, nativeImage, protocol } from 'electron'
import { join } from 'path'
import { registerIpc } from './ipc'
import { getMediaRoot, initDatabase } from './db'
import { startApiServer, stopApiServer } from './api-server'

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      bypassCSP: true,
      stream: true
    }
  }
])

// 解析应用图标路径（开发态 / 打包态）
function resolveAppIcon(): Electron.NativeImage | undefined {
  const candidates = [
    join(process.cwd(), 'build/icon.png'),
    join(__dirname, '../../build/icon.png'),
    join(app.getAppPath(), 'build/icon.png')
  ]
  for (const p of candidates) {
    const img = nativeImage.createFromPath(p)
    if (!img.isEmpty()) return img
  }
  return undefined
}

// 创建主窗口
function createWindow(): void {
  const icon = resolveAppIcon()
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 680,
    title: '素材管理系统',
    icon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  win.setMenuBarVisibility(false)

  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null)
  await initDatabase()
  registerIpc()
  const port = await startApiServer()
  console.log(`[api] ready at http://127.0.0.1:${port}`)

  protocol.registerFileProtocol('media', (request, callback) => {
    try {
      const url = request.url.replace(/^media:\/\//, '')
      const decoded = decodeURIComponent(url)
      const abs = join(getMediaRoot(), decoded)
      callback({ path: abs })
    } catch {
      callback({ error: -2 })
    }
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  stopApiServer()
  if (process.platform !== 'darwin') app.quit()
})
