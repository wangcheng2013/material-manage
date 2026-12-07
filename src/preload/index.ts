import { contextBridge, ipcRenderer } from 'electron'
import type {
  ListQuery,
  MediaPickMultiResult,
  MediaPickResult,
  MmInput,
  ModelMaterial,
  PdInput,
  ProductMaterial,
  PromptAsset,
  PromptAssetInput,
  RmmConfig,
  RmmConfigInput,
  RmmGroup,
  RmmGroupDetail,
  RmmGroupInput,
  RmmListQuery,
  RmmMaterial,
  RmmMaterialInput,
  Tag,
  TagInput,
  TagTreeNode,
  TagVtStat,
  VtInput,
  VtTemplate
} from '../shared/types'

type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string }

const api = {
  getPaths: (): Promise<
    ApiResult<{
      dataRoot: string
      dbPath: string
      mediaRoot: string
      configPath: string
      defaultDataRoot: string
      apiBaseUrl: string | null
    }>
  > => ipcRenderer.invoke('app:getPaths'),
  pickDataRoot: (): Promise<ApiResult<string | null>> => ipcRenderer.invoke('app:pickDataRoot'),
  setDataRoot: (payload: {
    path: string
    migrate?: boolean
  }): Promise<ApiResult<{ dataRoot: string; dbPath: string; mediaRoot: string }>> =>
    ipcRenderer.invoke('app:setDataRoot', payload),
  resetDataRoot: (): Promise<
    ApiResult<{ dataRoot: string; dbPath: string; mediaRoot: string }>
  > => ipcRenderer.invoke('app:resetDataRoot'),

  tag: {
    list: (): Promise<ApiResult<Tag[]>> => ipcRenderer.invoke('tag:list'),
    listTree: (): Promise<ApiResult<TagTreeNode[]>> => ipcRenderer.invoke('tag:listTree'),
    listVtStats: (): Promise<ApiResult<TagVtStat[]>> => ipcRenderer.invoke('tag:listVtStats'),
    create: (input: TagInput): Promise<ApiResult<Tag>> => ipcRenderer.invoke('tag:create', input),
    update: (id: string, input: TagInput): Promise<ApiResult<Tag>> =>
      ipcRenderer.invoke('tag:update', id, input),
    remove: (id: string): Promise<ApiResult<void>> => ipcRenderer.invoke('tag:remove', id)
  },

  vt: {
    list: (query?: ListQuery): Promise<ApiResult<VtTemplate[]>> =>
      ipcRenderer.invoke('vt:list', query),
    get: (id: string): Promise<ApiResult<VtTemplate | null>> => ipcRenderer.invoke('vt:get', id),
    create: (input: VtInput): Promise<ApiResult<VtTemplate>> =>
      ipcRenderer.invoke('vt:create', input),
    update: (id: string, input: VtInput): Promise<ApiResult<VtTemplate>> =>
      ipcRenderer.invoke('vt:update', id, input),
    remove: (id: string): Promise<ApiResult<void>> => ipcRenderer.invoke('vt:remove', id)
  },

  mm: {
    list: (query?: ListQuery): Promise<ApiResult<ModelMaterial[]>> =>
      ipcRenderer.invoke('mm:list', query),
    get: (id: string): Promise<ApiResult<ModelMaterial | null>> => ipcRenderer.invoke('mm:get', id),
    create: (input: MmInput): Promise<ApiResult<ModelMaterial>> =>
      ipcRenderer.invoke('mm:create', input),
    update: (id: string, input: MmInput): Promise<ApiResult<ModelMaterial>> =>
      ipcRenderer.invoke('mm:update', id, input),
    remove: (id: string): Promise<ApiResult<void>> => ipcRenderer.invoke('mm:remove', id)
  },

  pd: {
    list: (query?: ListQuery): Promise<ApiResult<ProductMaterial[]>> =>
      ipcRenderer.invoke('pd:list', query),
    get: (id: string): Promise<ApiResult<ProductMaterial | null>> =>
      ipcRenderer.invoke('pd:get', id),
    create: (input: PdInput): Promise<ApiResult<ProductMaterial>> =>
      ipcRenderer.invoke('pd:create', input),
    update: (id: string, input: PdInput): Promise<ApiResult<ProductMaterial>> =>
      ipcRenderer.invoke('pd:update', id, input),
    remove: (id: string): Promise<ApiResult<void>> => ipcRenderer.invoke('pd:remove', id)
  },

  ss: {
    list: (query?: ListQuery): Promise<ApiResult<PromptAsset[]>> =>
      ipcRenderer.invoke('ss:list', query),
    get: (id: string): Promise<ApiResult<PromptAsset | null>> => ipcRenderer.invoke('ss:get', id),
    create: (input: PromptAssetInput): Promise<ApiResult<PromptAsset>> =>
      ipcRenderer.invoke('ss:create', input),
    update: (id: string, input: PromptAssetInput): Promise<ApiResult<PromptAsset>> =>
      ipcRenderer.invoke('ss:update', id, input),
    remove: (id: string): Promise<ApiResult<void>> => ipcRenderer.invoke('ss:remove', id)
  },

  hk: {
    list: (query?: ListQuery): Promise<ApiResult<PromptAsset[]>> =>
      ipcRenderer.invoke('hk:list', query),
    get: (id: string): Promise<ApiResult<PromptAsset | null>> => ipcRenderer.invoke('hk:get', id),
    create: (input: PromptAssetInput): Promise<ApiResult<PromptAsset>> =>
      ipcRenderer.invoke('hk:create', input),
    update: (id: string, input: PromptAssetInput): Promise<ApiResult<PromptAsset>> =>
      ipcRenderer.invoke('hk:update', id, input),
    remove: (id: string): Promise<ApiResult<void>> => ipcRenderer.invoke('hk:remove', id)
  },

  rmm: {
    getConfig: (): Promise<ApiResult<RmmConfig>> => ipcRenderer.invoke('rmm:getConfig'),
    setConfig: (input: RmmConfigInput): Promise<ApiResult<RmmConfig>> =>
      ipcRenderer.invoke('rmm:setConfig', input)
  },

  rmmGroup: {
    list: (keyword?: string): Promise<ApiResult<RmmGroup[]>> =>
      ipcRenderer.invoke('rmmGroup:list', keyword),
    get: (id: string): Promise<ApiResult<RmmGroup | null>> =>
      ipcRenderer.invoke('rmmGroup:get', id),
    create: (input: RmmGroupInput): Promise<ApiResult<RmmGroup>> =>
      ipcRenderer.invoke('rmmGroup:create', input),
    update: (id: string, input: RmmGroupInput): Promise<ApiResult<RmmGroup>> =>
      ipcRenderer.invoke('rmmGroup:update', id, input),
    remove: (id: string): Promise<ApiResult<void>> => ipcRenderer.invoke('rmmGroup:remove', id),
    sync: (id: string): Promise<ApiResult<RmmGroup>> => ipcRenderer.invoke('rmmGroup:sync', id),
    detail: (id: string): Promise<ApiResult<RmmGroupDetail>> =>
      ipcRenderer.invoke('rmmGroup:detail', id)
  },

  rmmMaterial: {
    list: (query?: RmmListQuery): Promise<ApiResult<RmmMaterial[]>> =>
      ipcRenderer.invoke('rmmMaterial:list', query),
    get: (id: string): Promise<ApiResult<RmmMaterial | null>> =>
      ipcRenderer.invoke('rmmMaterial:get', id),
    create: (input: RmmMaterialInput): Promise<ApiResult<RmmMaterial>> =>
      ipcRenderer.invoke('rmmMaterial:create', input),
    update: (id: string, input: RmmMaterialInput): Promise<ApiResult<RmmMaterial>> =>
      ipcRenderer.invoke('rmmMaterial:update', id, input),
    remove: (id: string): Promise<ApiResult<void>> =>
      ipcRenderer.invoke('rmmMaterial:remove', id),
    sync: (id: string): Promise<ApiResult<RmmMaterial>> =>
      ipcRenderer.invoke('rmmMaterial:sync', id),
    refreshStatus: (id: string): Promise<ApiResult<RmmMaterial>> =>
      ipcRenderer.invoke('rmmMaterial:refreshStatus', id)
  },

  media: {
    pickVtVideo: (payload: {
      role: 'demo' | 'source'
      vtId?: string
      draftId?: string
      filters?: Electron.FileFilter[]
    }): Promise<ApiResult<MediaPickResult | null>> =>
      ipcRenderer.invoke('media:pickVtVideo', payload),
    pickAndCopy: (payload: {
      filters?: Electron.FileFilter[]
      subDir: string
    }): Promise<ApiResult<MediaPickResult | null>> =>
      ipcRenderer.invoke('media:pickAndCopy', payload),
    pickAndCopyMultiple: (payload: {
      filters?: Electron.FileFilter[]
      subDir: string
    }): Promise<ApiResult<MediaPickMultiResult | null>> =>
      ipcRenderer.invoke('media:pickAndCopyMultiple', payload),
    toFileUrl: (relativePath: string): Promise<ApiResult<string | null>> =>
      ipcRenderer.invoke('media:toFileUrl', relativePath),
    open: (relativePath: string): Promise<ApiResult<boolean>> =>
      ipcRenderer.invoke('media:open', relativePath),
    showInFolder: (relativePath: string): Promise<ApiResult<boolean>> =>
      ipcRenderer.invoke('media:showInFolder', relativePath),
    toMediaUrl: (relativePath: string): string =>
      'media://' + relativePath.split('/').map(encodeURIComponent).join('/')
  }
}

export type MaterialApi = typeof api

contextBridge.exposeInMainWorld('api', api)
