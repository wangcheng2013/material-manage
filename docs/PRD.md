# 需求文档

一个使用Electron 框架的素材管理系统。多模块管理不同类型的素材。每个类型的素材一个模块进行管理。

## 第一期支持视频模板VT和模特素材MM的管理

支持视频模板、模特素材、标签的增删改查功能。

### 视频模板（VT）

主要字段：
- VT编号，id，VT00001，VT+五位数字，数字自增，自动生成
- VT核心提示词，main_prompt
- VT结构化提示词，struct_prompt，结构化提示词 其实叫引导提示词，告诉LLM使用核心提示词有哪些注意事项
- VT核心提示词_英文版，main_prompt_en
- VT结构化提示词_英文版，struct_prompt_en，结构化提示词 其实叫引导提示词，告诉LLM使用核心提示词有哪些注意事项
- VT示例视频，demo_video_path，存储示例视频的路径（命名：`vt/{VT编号}_demo_{时间戳}.ext`）
- VT示例视频宽度，demo_video_width（由视频文件解析，不可手填）
- VT示例视频高度，demo_video_height（由视频文件解析，不可手填）
- VT示例视频时长，demo_video_duration（由视频文件解析，不可手填）
- VT标签，tags，存储标签，多个英文都好分隔
- VT来源，vt_source，字符串
- 来源网站，source_site
- 来源视频提示词，source_prompt
- 来源视频网址，source_url
- 来源视频，source_video_path，存储来源视频的路径（命名：`vt/{VT编号}_source_{时间戳}.ext`）
- 来源视频宽度，source_video_width（由视频文件解析，不可手填）
- 来源视频高度，source_video_height（由视频文件解析，不可手填）
- 来源视频时长，source_video_duration（由视频文件解析，不可手填）
- 是否有效，is_valid，有效/无效（1/0），默认有效；管理页可按状态筛选（默认筛有效）
- 是否包含模特，含/不含（1/0），默认不含
- 创建时间，create_time，自动生成
- 修改时间，modify_time，自动生成

VT核心提示词必填，其他都不是必填。

### 模特素材（MM）

主要字段：
- 模特编号，id，MM00001，MM+五位数字，数字自增，自动生成
- 模特描写，model_desc
- 模特详细提示词，model_prompt
- 模特专业评价，model_comment
- 模特全身照，full_shot_path
- 模特半身照，half_shot_path
- 模特大头照，head_shot_path
- 模特多视图，multi_views_shot，单张图片路径
- 模特魔改大头照，head_magic_shot_path
- 模特魔改多视图，multi_views_magic_shot，单张图片路径
- 模特标签，tags，存储标签，多个英文都好分隔
- 创建时间，create_time，自动生成
- 修改时间，modify_time，自动生成


模特描写必填，其他都不是必填。


### 标签（TAG）

主要字段：
- TAG编号，id
- 标签名字，name，必填
- 上级TAG编号，parent_id
- 创建时间，create_time，自动生成
- 修改时间，modify_time，自动生成

## 第二期 支持商品素材SKU和全部本地API

### 支持API

http接口输入模板ID查询模板的信息。

### 支持商品素材管理

### 商品素材（PD）

主要字段：
- 商品素材编号，id，SKU00001，SKU+五位数字，数字自增，自动生成
- 商品名称，sku_name，**必填**（其余字段均可选）
- 商品卖点，sku_sellpoint
- 目标用户，sku_user
- 使用场景，sku_space
- 商品材质，sku_material
- 商品素材全图，sku_full_path
- 商品LOGO图，sku_log_path
- 商品材质图，sku_material_path
- 商品素材图一，sku_single_path_1
- 商品素材图二，sku_single_path_2
- 商品素材图三，sku_single_path_3
- 商品素材图四，sku_single_path_4
- 商品素材图五，sku_single_path_5
- 商品素材图六，sku_single_path_6
- 商品素材图七，sku_single_path_7
- 商品素材图八，sku_single_path_8
- 附加来源说明，comment，网站和商品编号
- 商品素材标签，tags，存储标签，多个英文逗号分隔
- 创建时间，create_time，自动生成
- 修改时间，modify_time，自动生成

商品名称必填，其他都不是必填。



## 第三期 支持Lingjing远程模特素材RMM

### 远程模特素材（RMM）

参考文档：[rmm.md](./rmm.md)（TOB 素材库 OpenAPI：素材组 + 素材，对接字节虚拟人像素材库）。

#### 定位

**RMM 与 MM（本地模特素材）为两个独立管理模块**，无关联、不共用表、不互相引用编号。

| 模块 | 编号前缀 | 用途 |
|------|----------|------|
| MM | MM00001 | 纯本地模特素材库 |
| RMM | RMM00001 | 远程模特素材：本地管理 + 同步到字节素材库 |

侧栏独立入口：**远程素材分组**、**远程模特素材**；媒体入库目录使用 `rmm/{RMM编号}/`，与 `mm/` 分离。

#### 目标

在本地完成 RMM 的增删改查；创建/更新/删除时**同步到远程素材库**，并持久化远程返回的各类 ID 与状态，供视频生成使用 `asset://{assetId}` 引用。

#### 本地表结构（两张业务表）

与远程 OpenAPI 的「素材组 + 素材」两层对应，本地拆成两张表，职责清晰：

| 本地表 | 编号 | 对应远程 | 职责 |
|--------|------|----------|------|
| **RMM 素材表** `rmm_material` | RMM00001 | **素材**（Asset） | 模特业务字段、多视图/半身照、远程素材 ID 与同步状态 |
| **素材分组表** `rmm_group` | RMMG00001 | **素材组**（Asset Group） | 分组名称与描述、远程组 ID 与组级同步状态 |

关系：`rmm_material.group_id` → `rmm_group.id`（**创建素材时必选**，不可为空）。**须先创建分组，再创建素材**；一个分组可包含多条 RMM 素材，每条素材同步为远程组内的 **1 个素材**。

`sync_status` 为 **`rmm_material` / `rmm_group` 各自表上的字段**（组、素材各维护一层同步状态），不单独建 sync 表。

另：`rmm_tag` 关联标签；应用配置项见下表。

#### 与远程 API 的对应关系

**业务视角：一条 RMM 素材 = 一个远程素材（Asset）**。视频生成引用 `asset://{assetId}`。

| 层级 | 本地 | 远程（OpenAPI） |
|------|------|-----------------|
| 一条远程模特素材 | `rmm_material`（RMM00001） | **1 个素材**（Asset） |
| 所属分组 | `rmm_group`（RMMG00001） | **1 个素材组**（Asset Group，API 必填容器） |
| 同步图片 | `rmm_material.multi_views_shot` | 素材公网 URL |
| 半身照 | `rmm_material.half_shot_path` | 不同步，仅本地展示 |
| 业务引用 | RMM 编号 | 字节 `asset-xxx` → `asset://{assetId}` |

说明（与 rmm.md 一致）：

- 远程 **本地主键 ID**（数字）：组与素材各有 `result.id`，用于远程更新/删除/查询。
- 远程 **字节 ID**（字符串）：`group-xxx`（分组表持久化）、`asset-xxx`（**素材表持久化，业务引用**）。
- 创建素材时 `groupId` 传所选分组上的 `remote_group_local_id`（分组须已同步远程），不是 `group-xxx`。
- 素材是否可用以 **`rmm_material.sync_status`**（Active）为准；组是否已在远程创建看 **`rmm_group.sync_status`** 与 `remote_group_local_id`。

#### 业务流程

1. **创建分组**：在分组管理中新建 `rmm_group`（名称、描述等），需要时可单独触发分组同步远程。
2. **创建素材**：新建 `rmm_material` 时**必须选择已有分组**；未选分组不允许保存。
3. **同步素材**：仅上传该素材的 `multi_views_shot` 到远程，挂到所选分组对应的远程组下；分组未同步远程时，素材同步应失败并提示先同步分组。

#### 功能机制（除增删改查外）

##### 远程素材分组（`rmm_group`）

| 机制 | 说明 |
|------|------|
| **同步远程** | 手动触发：调远程建组 API，回写 `remote_group_local_id`、`remote_group_id`；更新 `sync_status` |
| **更新远程** | 改组名/描述后，若已同步远程，可推送更新到远程组 |
| **删除约束** | 组下仍有关联素材时禁止删除；已同步远程的组删除时需调远程删组（或软删本地记录） |
| **状态展示** | 列表展示 `sync_status`、远程组 ID、组内素材数量 |
| **前置依赖** | 素材同步前，所属分组须 `synced` 且 `remote_group_local_id` 有值 |

##### 远程模特素材（`rmm_material`）

| 机制 | 说明 |
|------|------|
| **选分组** | 创建/编辑时必选已有分组；保存时校验 `group_id` |
| **图片入库** | 选图复制到 `media/rmm/{RMM编号}/`；`half_shot_path` 仅本地，`multi_views_shot` 为远程同步源 |
| **同步远程** | 手动触发：校验分组已同步 → 多视图转公网 URL → 调远程建素材 API → 轮询至 Active |
| **换图** | 远程不支持改 URL；换多视图 = 删远程旧素材 + 建新素材，更新本地 `remote_asset_*` |
| **异步轮询** | 上传后远程 Processing；定时/手动轮询 `asset/detail` 直至 Active 或 Failed |
| **引用输出** | 同步成功后对外提供 `asset://{remote_asset_id}`，供视频生成引用 |
| **预览** | 可拉取远程 `vendor_url`（约 12h 有效，不长期缓存） |
| **标签** | 通过 `rmm_tag` 关联全局标签，逻辑同 MM |
| **本地优先** | 同步失败不回滚本地；记录 `sync_error`，支持重试 |

##### 共用机制

- **应用配置**：API Base URL、API Key、公网 URL 策略（设置页维护）
- **HTTP API**：外部可通过 `/api/rmm`、`/api/rmm-group` 读取素材/分组及 `asset_ref`
- **列表筛选**：按 `sync_status`、标签、所属分组筛选

#### 同步原则（待实现）

1. **本地优先**：增删改以本地库与 `media/rmm/` 为准；同步失败不回滚本地，记录 `sync_status` / `sync_error` 供重试。
2. **先组后素材**：分组与素材分开管理；**不自动建组**。创建素材前分组须已存在；素材同步前所属分组须已在远程创建（`rmm_group.sync_status=synced` 且 `remote_group_local_id` 有值）。
3. **仅同步多视图**：只有 `multi_views_shot` 上传远程；`half_shot_path` 不入库远程。换多视图 = 远程删旧素材建新（远程不支持改 URL）。
4. **公网 URL**：远程创建素材需 **HTTP/HTTPS 公网 URL**（≤2048 字符）。同步前将本地文件变为公网可访问地址（实现阶段选型）。
5. **异步状态**：上传后轮询直至 `remote_asset_status=1`（Active）或 `2`（Failed）；仅 Active 可用于生成。
6. **配置**：`domain`、API Key 存应用配置，见下表。

#### 应用配置（非业务表）

| 配置项 | 说明 |
|--------|------|
| `rmm_api_base_url` | 如 `https://model.jdcloud.com/joycreator/openApi` |
| `rmm_api_key` | `Authorization: Bearer pk-xxx` |
| `rmm_public_url_base` | 可选，本地媒体转公网 URL 策略（实现时定） |

---

### RMM 素材表（rmm_material）

本地表：`rmm_material`  
本地编号：`RMM00001`（RMM + 五位自增）

远程模特素材主表：业务内容 + 远程**素材**同步状态。独立建表，不与 `model_material`（MM）混用。

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| id | TEXT | 是 | RMM00001 |
| group_id | TEXT | 是 | 关联 `rmm_group.id`；**创建素材时必选** |
| model_desc | TEXT | 是 | 模特描写 |
| model_prompt | TEXT | 否 | 详细提示词 |
| model_comment | TEXT | 否 | 专业评价 |
| half_shot_path | TEXT | 否 | 半身照（仅本地，界面展示，不同步远程） |
| multi_views_shot | TEXT | 否 | 多视图（单张，**唯一参与远程同步**的图片） |
| public_url | TEXT | 否 | 多视图上次同步使用的公网 URL |
| remote_asset_local_id | INTEGER | 否 | 远程素材 `result.id`（Long） |
| remote_asset_id | TEXT | 否 | 字节 `asset-xxx`；引用 `asset://{remote_asset_id}` |
| remote_asset_status | INTEGER | 否 | 0=处理中，1=可用，2=失败 |
| vendor_status | TEXT | 否 | Processing / Active / Failed |
| error_msg | TEXT | 否 | 远程素材失败原因 |
| vendor_url | TEXT | 否 | 预览临时 URL（约 12h，勿长期缓存） |
| vendor_url_fetched_at | TEXT | 否 | 上次拉取 vendorUrl 时间 |
| sync_status | TEXT | 是 | 该条素材远程同步状态，见下表 |
| sync_error | TEXT | 否 | 最近一次同步失败原因 |
| last_sync_time | TEXT | 否 | 最近一次同步成功时间 |
| create_time | TEXT | 是 | 创建时间 |
| modify_time | TEXT | 是 | 修改时间 |

标签：关联表 `rmm_tag`（`rmm_id` + `tag_id`），逻辑同 `mm_tag`。

`sync_status`（`rmm_material` 字段，非独立表）：

| 值 | 含义 |
|----|------|
| `none` | 从未同步 |
| `pending` | 待同步 |
| `syncing` | 同步中 |
| `synced` | 远程素材为 Active |
| `failed` | 同步失败 |

模特描写、所属分组必填，其余可选。删除分组前须确认其下无关联素材（或禁止删除）。

---

### 素材分组表（rmm_group）

本地表：`rmm_group`  
本地编号：`RMMG00001`（RMMG + 五位自增）

对应远程 **素材组**（Asset Group）。**须先于素材创建**；存分组信息、远程组 ID 及**组级**同步状态。组内可有多条 `rmm_material`。

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| id | TEXT | 是 | RMMG00001 |
| name | TEXT | 是 | 分组名称，同步到远程（1–64 字符） |
| description | TEXT | 否 | 分组描述（0–300 字符） |
| group_type | TEXT | 否 | 固定 `AIGC` |
| remote_group_local_id | INTEGER | 否 | 远程素材组 `result.id`（Long） |
| remote_group_id | TEXT | 否 | 字节 `group-xxx` |
| remote_group_status | INTEGER | 否 | 远程组状态镜像 |
| sync_status | TEXT | 是 | 远程组同步状态，见下表 |
| sync_error | TEXT | 否 | 最近一次失败原因 |
| last_sync_time | TEXT | 否 | 最近一次成功同步时间 |
| create_time | TEXT | 是 | 创建时间 |
| modify_time | TEXT | 是 | 修改时间 |

`sync_status`（`rmm_group` 字段，非独立表）：

| 值 | 含义 |
|----|------|
| `pending` | 待创建远程组 |
| `syncing` | 同步中 |
| `synced` | 远程组已创建 |
| `failed` | 失败 |
| `deleted` | 已删远程（软删记录） |

分组名称必填。删除前须校验是否仍有关联的 `rmm_material`。

---

### 标签关联（rmm_tag）

| 字段 | 类型 | 说明 |
|------|------|------|
| rmm_id | TEXT | 关联 `rmm_material.id` |
| tag_id | TEXT | 关联 `tag.id` |

主键 `(rmm_id, tag_id)`。标签仍共用全局 `tag` 表；删除标签时需校验是否被 RMM 引用。

---

### 编号序列（id_seq）

| prefix | 用途 |
|--------|------|
| RMM | RMM 素材（`rmm_material`） |
| RMMG | 素材分组（`rmm_group`） |

---

### 远程 API 映射

| 本地操作 | 远程接口 |
|----------|----------|
| 创建/同步分组 | POST `/v1/asset/group/create`（或更新/查详情） |
| 创建 RMM 素材并同步 | POST `/v1/asset/create`（多视图，挂到所选分组的 `remote_group_local_id`） |
| 更换多视图 | DELETE `/v1/asset/{remote_asset_local_id}` → POST `/v1/asset/create` |
| 改组名/描述 | POST `/v1/asset/group/{remote_group_local_id}` |
| 轮询素材状态 | POST `/v1/asset/detail/{remote_asset_local_id}` |
| 查组详情 | POST `/v1/asset/group/detail/{remote_group_local_id}` |

---

### 本地 HTTP API（规划）

独立于 MM，例如：

- `GET /api/rmm/RMM00001` — 返回 `rmm_material`、所属 `rmm_group`、标签、图片路径及 `*_abs`、`asset_ref` 等
- `POST /api/rmm/RMM00001/sync` — 触发该条素材同步（可选）
- `GET /api/rmm-group/RMMG00001` — 返回分组及组内素材列表（可选）
- `POST /api/rmm-group/RMMG00001/sync` — 触发分组同步远程（可选）

**不扩展** `GET /api/mm/*`。

---

### 图片规格（远程校验）

| 类型 | 要求 |
|------|------|
| Image | jpeg/png/webp；宽高比 [0.4, 2.5]；宽高 [300, 6000]px；≤30MB |

---

### 第三期范围说明

- **本期 PRD**：独立 RMM 模块的表结构、同步模型、与 rmm.md 对齐；**不修改 MM 表结构**。
- **后续实现**：侧栏「远程素材分组」「远程模特素材」、远程配置、分组/素材分开同步与轮询、公网 URL 方案、独立 `/api/rmm` 与 `/api/rmm-group`；不在本期改代码。



## 第四期 支持风格库、勾子库

### 概述
支持风格库SS、勾子库HK的增删改查功能。

### 风格（SS）

主要字段：
- SS编号，id，SS00001，SS+五位数字，数字自增，自动生成
- SS名称，name，必填
- SS描述，description
- SS核心提示词，main_prompt
- SS结构化提示词，struct_prompt，结构化提示词 其实叫引导提示词，告诉LLM使用核心提示词有哪些注意事项
- SS核心提示词_英文版，main_prompt_en
- SS结构化提示词_英文版，struct_prompt_en，结构化提示词 其实叫引导提示词，告诉LLM使用核心提示词有哪些注意事项
- SS示例视频，demo_video_path，存储示例视频的路径（命名：`vt/{VT编号}_demo_{时间戳}.ext`）
- SS示例图片，demo_pic_path，存储示例图片的路径
- SS标签，tags，存储标签，多个英文都好分隔
- 是否有效，is_valid，有效/无效（1/0），默认有效；管理页可按状态筛选（默认筛有效）
- 创建时间，create_time，自动生成
- 修改时间，modify_time，自动生成

SS名称、核心提示词必填，其他都不是必填。



### 勾子（HK）

主要字段：
- HK编号，id，HK00001，HK+五位数字，数字自增，自动生成
- HK名称，name，必填
- HK描述，description
- HK核心提示词，main_prompt
- HK结构化提示词，struct_prompt，结构化提示词 其实叫引导提示词，告诉LLM使用核心提示词有哪些注意事项
- HK核心提示词_英文版，main_prompt_en
- HK结构化提示词_英文版，struct_prompt_en，结构化提示词 其实叫引导提示词，告诉LLM使用核心提示词有哪些注意事项
- HK示例视频，demo_video_path，存储示例视频的路径（命名：`vt/{VT编号}_demo_{时间戳}.ext`）
- HK示例图片，demo_pic_path，存储示例图片的路径
- HK标签，tags，存储标签，多个英文都好分隔
- 是否有效，is_valid，有效/无效（1/0），默认有效；管理页可按状态筛选（默认筛有效）
- 创建时间，create_time，自动生成
- 修改时间，modify_time，自动生成

HK名称、核心提示词必填，其他都不是必填。




## 第五期 导出script支持aitemp和lingjing

### 导出到aitemplate




### 导出到lingjing

指定目录为 D:\Document\Vedios\Brandon\202610199灵境创意

视频模板的示例视频导出到video的子目录。

视频模板id，创意提示词、引导提示词、视频模板的相对路径，导出到xls文件，对应前三列。










## 后续可能

话术库、场景库、人设库、结构库、形式库  这几个后面再说，人设库其实跟模特库有点像。又不一样，无语，那就考虑加一个角色库（人设+形象）
