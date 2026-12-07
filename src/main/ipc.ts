import { dialog, ipcMain, shell } from 'electron'
import path from 'path'
import {
  DEFAULT_DATA_ROOT,
  getConfigPath,
  getDataRoot,
  getDbPath,
  getMediaRoot,
  getRmmConfig,
  persistDb,
  reopenDatabase,
  resetDataRoot,
  setDataRoot,
  setRmmConfig,
  toAbsMediaPath
} from './db'
import { pickAndCopy, pickAndCopyMultiple, pickVtVideo } from './media'
import { getApiBaseUrl } from './api-server'
import * as tagService from './services/tag'
import * as vtService from './services/vt'
import * as mmService from './services/mm'
import * as pdService from './services/pd'
import * as rmmGroupService from './services/rmm-group'
import * as rmmMaterialService from './services/rmm-material'
import * as promptAssetService from './services/prompt-asset'
import type {
  ListQuery,
  MmInput,
  PdInput,
  PromptAssetInput,
  RmmConfigInput,
  RmmGroupInput,
  RmmListQuery,
  RmmMaterialInput,
  TagInput,
  VtInput
} from '../shared/types'

// 包装同步服务为 IPC 响应，统一错误消息
function wrap<T>(fn: () => T): { ok: true; data: T } | { ok: false; error: string } {
  try {
    return { ok: true, data: fn() }
  } catch (e: unknown) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

// 包装异步服务为 IPC 响应
async function asyncWrap<T>(
  fn: () => Promise<T>
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    return { ok: true, data: await fn() }
  } catch (e: unknown) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

// 注册全部 IPC 通道（调用前需先 await initDatabase）
export function registerIpc(): void {
  ipcMain.handle('app:getPaths', () =>
    wrap(() => ({
      dataRoot: getDataRoot(),
      dbPath: getDbPath(),
      mediaRoot: getMediaRoot(),
      configPath: getConfigPath(),
      defaultDataRoot: DEFAULT_DATA_ROOT,
      apiBaseUrl: getApiBaseUrl()
    }))
  )

  ipcMain.handle('app:pickDataRoot', async () => {
    try {
      const result = await dialog.showOpenDialog({
        properties: ['openDirectory', 'createDirectory']
      })
      if (result.canceled || !result.filePaths[0]) return { ok: true, data: null }
      return { ok: true, data: result.filePaths[0] }
    } catch (e: unknown) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })

  ipcMain.handle(
    'app:setDataRoot',
    (_e, payload: { path: string; migrate?: boolean }) =>
      wrap(() => {
        persistDb()
        const result = setDataRoot(payload.path, payload.migrate !== false)
        reopenDatabase()
        return {
          ...result,
          dbPath: getDbPath(),
          mediaRoot: getMediaRoot()
        }
      })
  )

  ipcMain.handle('app:resetDataRoot', () =>
    wrap(() => {
      persistDb()
      const result = resetDataRoot()
      reopenDatabase()
      return {
        ...result,
        dbPath: getDbPath(),
        mediaRoot: getMediaRoot()
      }
    })
  )

  ipcMain.handle('tag:list', () => wrap(() => tagService.listTags()))
  ipcMain.handle('tag:listTree', () => wrap(() => tagService.listTagTree()))
  ipcMain.handle('tag:listVtStats', () => wrap(() => tagService.listTagVtStats()))
  ipcMain.handle('tag:create', (_e, input: TagInput) => wrap(() => tagService.createTag(input)))
  ipcMain.handle('tag:update', (_e, id: string, input: TagInput) =>
    wrap(() => tagService.updateTag(id, input))
  )
  ipcMain.handle('tag:remove', (_e, id: string) => wrap(() => tagService.removeTag(id)))

  ipcMain.handle('vt:list', (_e, query: ListQuery) => wrap(() => vtService.listVt(query || {})))
  ipcMain.handle('vt:get', (_e, id: string) => wrap(() => vtService.getVt(id)))
  ipcMain.handle('vt:create', (_e, input: VtInput) => wrap(() => vtService.createVt(input)))
  ipcMain.handle('vt:update', (_e, id: string, input: VtInput) =>
    wrap(() => vtService.updateVt(id, input))
  )
  ipcMain.handle('vt:remove', (_e, id: string) => wrap(() => vtService.removeVt(id)))

  ipcMain.handle('mm:list', (_e, query: ListQuery) => wrap(() => mmService.listMm(query || {})))
  ipcMain.handle('mm:get', (_e, id: string) => wrap(() => mmService.getMm(id)))
  ipcMain.handle('mm:create', (_e, input: MmInput) => wrap(() => mmService.createMm(input)))
  ipcMain.handle('mm:update', (_e, id: string, input: MmInput) =>
    wrap(() => mmService.updateMm(id, input))
  )
  ipcMain.handle('mm:remove', (_e, id: string) => wrap(() => mmService.removeMm(id)))

  ipcMain.handle('pd:list', (_e, query: ListQuery) => wrap(() => pdService.listPd(query || {})))
  ipcMain.handle('pd:get', (_e, id: string) => wrap(() => pdService.getPd(id)))
  ipcMain.handle('pd:create', (_e, input: PdInput) => wrap(() => pdService.createPd(input)))
  ipcMain.handle('pd:update', (_e, id: string, input: PdInput) =>
    wrap(() => pdService.updatePd(id, input))
  )
  ipcMain.handle('pd:remove', (_e, id: string) => wrap(() => pdService.removePd(id)))

  ipcMain.handle('ss:list', (_e, query: ListQuery) =>
    wrap(() => promptAssetService.listPromptAssets('SS', query || {}))
  )
  ipcMain.handle('ss:get', (_e, id: string) =>
    wrap(() => promptAssetService.getPromptAsset('SS', id))
  )
  ipcMain.handle('ss:create', (_e, input: PromptAssetInput) =>
    wrap(() => promptAssetService.createPromptAsset('SS', input))
  )
  ipcMain.handle('ss:update', (_e, id: string, input: PromptAssetInput) =>
    wrap(() => promptAssetService.updatePromptAsset('SS', id, input))
  )
  ipcMain.handle('ss:remove', (_e, id: string) =>
    wrap(() => promptAssetService.removePromptAsset('SS', id))
  )

  ipcMain.handle('hk:list', (_e, query: ListQuery) =>
    wrap(() => promptAssetService.listPromptAssets('HK', query || {}))
  )
  ipcMain.handle('hk:get', (_e, id: string) =>
    wrap(() => promptAssetService.getPromptAsset('HK', id))
  )
  ipcMain.handle('hk:create', (_e, input: PromptAssetInput) =>
    wrap(() => promptAssetService.createPromptAsset('HK', input))
  )
  ipcMain.handle('hk:update', (_e, id: string, input: PromptAssetInput) =>
    wrap(() => promptAssetService.updatePromptAsset('HK', id, input))
  )
  ipcMain.handle('hk:remove', (_e, id: string) =>
    wrap(() => promptAssetService.removePromptAsset('HK', id))
  )

  ipcMain.handle('rmm:getConfig', () => wrap(() => getRmmConfig()))
  ipcMain.handle('rmm:setConfig', (_e, input: RmmConfigInput) => wrap(() => setRmmConfig(input)))

  ipcMain.handle('rmmGroup:list', (_e, keyword?: string) =>
    wrap(() => rmmGroupService.listRmmGroups(keyword))
  )
  ipcMain.handle('rmmGroup:get', (_e, id: string) => wrap(() => rmmGroupService.getRmmGroup(id)))
  ipcMain.handle('rmmGroup:create', (_e, input: RmmGroupInput) =>
    wrap(() => rmmGroupService.createRmmGroup(input))
  )
  ipcMain.handle('rmmGroup:update', (_e, id: string, input: RmmGroupInput) =>
    wrap(() => rmmGroupService.updateRmmGroup(id, input))
  )
  ipcMain.handle('rmmGroup:remove', (_e, id: string) => wrap(() => rmmGroupService.removeRmmGroup(id)))
  ipcMain.handle('rmmGroup:sync', (_e, id: string) =>
    asyncWrap(() => rmmGroupService.syncRmmGroup(id))
  )
  ipcMain.handle('rmmGroup:detail', (_e, id: string) =>
    asyncWrap(() => rmmGroupService.getRmmGroupDetail(id))
  )

  ipcMain.handle('rmmMaterial:list', (_e, query: RmmListQuery) =>
    wrap(() => rmmMaterialService.listRmmMaterials(query || {}))
  )
  ipcMain.handle('rmmMaterial:get', (_e, id: string) =>
    wrap(() => rmmMaterialService.getRmmMaterial(id))
  )
  ipcMain.handle('rmmMaterial:create', (_e, input: RmmMaterialInput) =>
    wrap(() => rmmMaterialService.createRmmMaterial(input))
  )
  ipcMain.handle('rmmMaterial:update', (_e, id: string, input: RmmMaterialInput) =>
    wrap(() => rmmMaterialService.updateRmmMaterial(id, input))
  )
  ipcMain.handle('rmmMaterial:remove', (_e, id: string) =>
    asyncWrap(() => rmmMaterialService.removeRmmMaterial(id))
  )
  ipcMain.handle('rmmMaterial:sync', (_e, id: string) =>
    asyncWrap(() => rmmMaterialService.syncRmmMaterial(id))
  )
  ipcMain.handle('rmmMaterial:refreshStatus', (_e, id: string) =>
    asyncWrap(() => rmmMaterialService.refreshRmmMaterialStatus(id))
  )

  ipcMain.handle(
    'media:pickVtVideo',
    async (
      _e,
      payload: {
        role: 'demo' | 'source'
        vtId?: string
        draftId?: string
        filters?: Electron.FileFilter[]
      }
    ) => {
      try {
        const data = await pickVtVideo(payload)
        return { ok: true, data }
      } catch (e: unknown) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) }
      }
    }
  )

  ipcMain.handle(
    'media:pickAndCopy',
    async (_e, payload: { filters?: Electron.FileFilter[]; subDir: string }) => {
      try {
        const data = await pickAndCopy(payload)
        return { ok: true, data }
      } catch (e: unknown) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) }
      }
    }
  )

  ipcMain.handle(
    'media:pickAndCopyMultiple',
    async (_e, payload: { filters?: Electron.FileFilter[]; subDir: string }) => {
      try {
        const data = await pickAndCopyMultiple(payload)
        return { ok: true, data }
      } catch (e: unknown) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) }
      }
    }
  )

  ipcMain.handle('media:toFileUrl', (_e, relativePath: string) =>
    wrap(() => {
      const abs = toAbsMediaPath(relativePath)
      if (!abs) return null
      return 'file:///' + abs.replace(/\\/g, '/')
    })
  )

  ipcMain.handle('media:open', async (_e, relativePath: string) => {
    try {
      const abs = toAbsMediaPath(relativePath)
      if (!abs) return { ok: false, error: '路径无效' }
      const err = await shell.openPath(abs)
      if (err) return { ok: false, error: err }
      return { ok: true, data: true }
    } catch (e: unknown) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })

  ipcMain.handle('media:showInFolder', async (_e, relativePath: string) => {
    try {
      const abs = toAbsMediaPath(relativePath)
      if (!abs) return { ok: false, error: '路径无效' }
      shell.showItemInFolder(path.normalize(abs))
      return { ok: true, data: true }
    } catch (e: unknown) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })
}
