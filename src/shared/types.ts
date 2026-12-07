export interface Tag {
  id: string
  name: string
  parent_id: string | null
  create_time: string
  modify_time: string
}

export interface TagTreeNode extends Tag {
  children: TagTreeNode[]
}

export interface VtTemplate {
  id: string
  main_prompt: string
  struct_prompt: string | null
  main_prompt_en: string | null
  struct_prompt_en: string | null
  demo_video_path: string | null
  demo_video_width: number | null
  demo_video_height: number | null
  demo_video_duration: number | null
  vt_source: string | null
  source_site: string | null
  source_prompt: string | null
  source_url: string | null
  source_video_path: string | null
  source_video_width: number | null
  source_video_height: number | null
  source_video_duration: number | null
  is_valid: number
  has_model: number
  create_time: string
  modify_time: string
  tag_ids: string[]
  tag_names: string[]
}

export interface PromptAsset {
  id: string
  name: string
  description: string | null
  main_prompt: string
  struct_prompt: string | null
  main_prompt_en: string | null
  struct_prompt_en: string | null
  demo_video_path: string | null
  demo_pic_path: string | null
  is_valid: number
  create_time: string
  modify_time: string
  tag_ids: string[]
  tag_names: string[]
}

export interface PromptAssetInput {
  name: string
  description?: string | null
  main_prompt: string
  struct_prompt?: string | null
  main_prompt_en?: string | null
  struct_prompt_en?: string | null
  demo_video_path?: string | null
  demo_pic_path?: string | null
  is_valid?: number
  tag_ids?: string[]
}

export interface VtInput {
  main_prompt: string
  struct_prompt?: string | null
  main_prompt_en?: string | null
  struct_prompt_en?: string | null
  demo_video_path?: string | null
  demo_video_width?: number | null
  demo_video_height?: number | null
  demo_video_duration?: number | null
  vt_source?: string | null
  source_site?: string | null
  source_prompt?: string | null
  source_url?: string | null
  source_video_path?: string | null
  source_video_width?: number | null
  source_video_height?: number | null
  source_video_duration?: number | null
  is_valid?: number
  has_model?: number
  tag_ids?: string[]
}

export interface ModelMaterial {
  id: string
  model_desc: string
  model_prompt: string | null
  model_comment: string | null
  full_shot_path: string | null
  half_shot_path: string | null
  head_shot_path: string | null
  multi_views_shot: string | null
  head_magic_shot_path: string | null
  multi_views_magic_shot: string | null
  create_time: string
  modify_time: string
  tag_ids: string[]
  tag_names: string[]
}

export interface MmInput {
  model_desc: string
  model_prompt?: string | null
  model_comment?: string | null
  full_shot_path?: string | null
  half_shot_path?: string | null
  head_shot_path?: string | null
  multi_views_shot?: string | null
  head_magic_shot_path?: string | null
  multi_views_magic_shot?: string | null
  tag_ids?: string[]
}

export interface ProductMaterial {
  id: string
  sku_name: string
  sku_sellpoint: string | null
  sku_user: string | null
  sku_space: string | null
  sku_material: string | null
  sku_full_path: string | null
  sku_log_path: string | null
  sku_material_path: string | null
  sku_single_path_1: string | null
  sku_single_path_2: string | null
  sku_single_path_3: string | null
  sku_single_path_4: string | null
  sku_single_path_5: string | null
  sku_single_path_6: string | null
  sku_single_path_7: string | null
  sku_single_path_8: string | null
  comment: string | null
  create_time: string
  modify_time: string
  tag_ids: string[]
  tag_names: string[]
}

export interface PdInput {
  sku_name: string
  sku_sellpoint?: string | null
  sku_user?: string | null
  sku_space?: string | null
  sku_material?: string | null
  sku_full_path?: string | null
  sku_log_path?: string | null
  sku_material_path?: string | null
  sku_single_path_1?: string | null
  sku_single_path_2?: string | null
  sku_single_path_3?: string | null
  sku_single_path_4?: string | null
  sku_single_path_5?: string | null
  sku_single_path_6?: string | null
  sku_single_path_7?: string | null
  sku_single_path_8?: string | null
  comment?: string | null
  tag_ids?: string[]
}

export interface ListQuery {
  keyword?: string
  tagIds?: string[]
  /** 1=有效 0=无效；不传则不过滤 */
  isValid?: number | null
}

export interface TagInput {
  name: string
  parent_id?: string | null
}

export interface TagVtStat {
  tag_id: string
  tag_name: string
  parent_id: string | null
  vt_count: number
}

export interface MediaPickResult {
  relativePath: string
  fileName: string
}

export interface MediaPickMultiResult {
  relativePaths: string[]
  fileNames: string[]
}

export type RmmSyncStatus =
  | 'none'
  | 'pending'
  | 'syncing'
  | 'synced'
  | 'failed'
  | 'deleted'

export type RmmGroupSyncStatus = 'pending' | 'syncing' | 'synced' | 'failed' | 'deleted'

export interface RmmGroup {
  id: string
  name: string
  description: string | null
  group_type: string | null
  remote_group_local_id: number | null
  remote_group_id: string | null
  remote_group_status: number | null
  sync_status: RmmGroupSyncStatus
  sync_error: string | null
  last_sync_time: string | null
  create_time: string
  modify_time: string
  material_count: number
}

export interface RmmGroupInput {
  name: string
  description?: string | null
  group_type?: string | null
}

export interface RmmRemoteGroupInfo {
  id: number
  groupId?: string
  groupName?: string
  groupDesc?: string | null
  groupType?: string
  provider?: string
  pin?: string
  appId?: string
  refType?: number
  status?: number
  createTime?: string
  updateTime?: string
}

export interface RmmGroupDetail {
  local: RmmGroup
  remote: RmmRemoteGroupInfo | null
  remote_error: string | null
}

export interface RmmMaterial {
  id: string
  group_id: string
  group_name?: string
  model_desc: string
  model_prompt: string | null
  model_comment: string | null
  half_shot_path: string | null
  multi_views_shot: string | null
  public_url: string | null
  remote_asset_local_id: number | null
  remote_asset_id: string | null
  remote_asset_status: number | null
  vendor_status: string | null
  error_msg: string | null
  vendor_url: string | null
  vendor_url_fetched_at: string | null
  sync_status: RmmSyncStatus
  sync_error: string | null
  last_sync_time: string | null
  create_time: string
  modify_time: string
  tag_ids: string[]
  tag_names: string[]
  asset_ref: string | null
}

export interface RmmMaterialInput {
  group_id: string
  model_desc: string
  model_prompt?: string | null
  model_comment?: string | null
  half_shot_path?: string | null
  multi_views_shot?: string | null
  public_url?: string | null
  tag_ids?: string[]
}

export interface RmmListQuery {
  keyword?: string
  tagIds?: string[]
  groupId?: string
  syncStatus?: string
}

export interface RmmConfig {
  rmm_api_base_url: string
  rmm_api_key: string
  rmm_public_url_base: string
}

export interface RmmConfigInput {
  rmm_api_base_url?: string
  rmm_api_key?: string
  rmm_public_url_base?: string
}
