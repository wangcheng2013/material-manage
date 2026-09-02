TOB素材管理API文档（供外部使用）
一、概述
本文档面向外部TOB用户，提供字节素材库管理API的完整说明。素材库支持上传和管理虚拟人像素材（人脸、人物等），用于提升视频生成效果。

1.1 适用场景
虚拟人像视频生成（人脸、人物角色）
素材复用（一次上传，多次使用）
1.2 前置条件
使用素材库API前，需确保：

已获取有效的API Key（Authorization: Bearer pk-xxxxxxxx）
二、接口设计说明
2.1 身份认证
认证方式	Header格式	说明
API Key	Authorization: Bearer pk-xxxxxxxx	必传，用于识别调用方身份
2.2 数据隔离
每个API Key只能操作自己创建的素材组和素材
不同API Key之间数据完全隔离
2.3 基础URL
{domain}/joycreator/openApi
2.4 请求ID
可选Header：x-jdcloud-request-id: ${trace-id}，用于日志追踪和问题排查。

2.5 核心流程
1. 创建素材组 → 获得本地ID和字节groupId
2. 创建素材 → 获得本地ID和字节assetId
3. 确认素材状态为Active（轮询或等待）
4. 调用视频生成API，使用 asset://assetId 引用素材
三、素材管理接口详情
3.1 创建素材组
接口路径：POST /joycreator/openApi/v1/asset/group/create

请求示例：

curl -X POST '{domain}/joycreator/openApi/v1/asset/group/create' \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer pk-*******' \
  -H 'x-jdcloud-request-id: trace-001' \
  -d '{
    "Name": "tenant-A-group",
    "Description": "租户A的素材组",
    "GroupType": "AIGC"
  }'
入参说明：

字段	类型	必填	边界限制	说明
Name	string	是	1-64字符，不能为空或纯空格	素材组名称，用于展示和搜索
Description	string	否	0-300字符	素材组描述，可选
GroupType	string	否	仅支持"AIGC"（不传默认AIGC）	素材组类型：虚拟人像
入参边界详细说明：

字段	有效范围	无效示例	校验规则
Name	1-64字符，非空	""、" "、"超过64字符的名称..."	trim后长度1-64，不能为空
Description	0-300字符	"超过300字符的描述..."	trim后长度0-300，可为空
GroupType	"AIGC"或不传	"OTHER"、"IMAGE"、"VIDEO"	仅支持AIGC，其他值无效或默认AIGC
出参示例：

成功：

{
  "requestId": "trace-001",
  "error": null,
  "result": {
    "id": 1001,
    "groupId": "group-2026XXXXXXXX-XXXXX"
  }
}
失败（Name为空）：

{
  "requestId": "trace-001",
  "error": {
    "code": 400,
    "message": "Name不能为空"
  },
  "result": {}
}
失败（字节API异常）：

{
  "requestId": "trace-001",
  "error": {
    "code": 500,
    "message": "素材组创建失败，未返回groupId"
  },
  "result": {}
}
出参字段说明：

字段	类型	说明
requestId	string	请求ID，用于日志追踪
error	object	错误信息，成功时为null
error.code	int	错误码（400=参数错误，500=服务异常）
error.message	string	错误描述
result.id	Long	本地数据库主键ID，后续操作使用此ID
result.groupId	string	字节素材组ID（格式：group-xxx），用于跨系统引用
业务说明：

返回的id是本地数据库主键，后续创建素材、查询、更新、删除都使用此ID
返回的groupId是字节素材组ID，主要用于展示或跨系统引用
系统自动将素材组关联到当前API Key
3.2 创建素材（上传素材）
接口路径：POST /joycreator/openApi/v1/asset/create

请求示例：

curl -X POST '{domain}/joycreator/openApi/v1/asset/create' \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer pk-*******' \
  -H 'x-jdcloud-request-id: trace-002' \
  -d '{
    "groupId": 1001,
    "URL": "https://your-cdn.example.com/face.jpg",
    "AssetType": "Image",
    "Name": "test-face"
  }'
入参说明：

字段	类型	必填	边界限制	说明
groupId	Long	是	必须为正整数，且归属于当前API Key	本地素材组ID（不是字节groupId）
URL	string	是	必须为HTTP/HTTPS公网URL，长度≤2048字符	素材公网可下载URL
AssetType	string	是	仅支持"Image"/"Video"/"Audio"	素材类型
Name	string	否	0-64字符	素材名称，仅用于搜索展示
入参边界详细说明：

字段	有效范围	无效示例	校验规则
groupId	正整数，且归属当前API Key	null、0、-1、"abc"、不归属的ID	必须为>0的Long类型，系统校验归属权限
URL	HTTP/HTTPS公网URL	"ftp://xxx"、base64编码、内网URL、空字符串、超长URL	必须公网可访问，长度≤2048
AssetType	"Image"/"Video"/"Audio"	"FILE"、"TEXT"、"VIDEO"、"image"（小写）	仅支持三种类型，大小写敏感
Name	0-64字符	"超过64字符的名称..."	trim后长度0-64，可为空
素材规格限制（火山方硬性要求）：

类型	格式	尺寸/时长限制	大小限制	其他要求
Image	jpeg/png/webp	宽高比[0.4,2.5]，宽高[300,6000]px	≤30MB	建议分辨率≥720p
Video	mp4/mov	时长[2,15]s，480p或720p，FPS[24,60]	≤50MB	总时长不超过15s
Audio	wav/mp3	时长[2,15]s	≤15MB	总时长不超过15s
重要说明：

groupId必须传入本地素材组ID（数字类型，如1001），不是字节ID（如group-xxx）
系统会校验该素材组是否归属于当前API Key，不归属则返回404错误
URL不支持base64，必须是公网可下载的HTTP/HTTPS URL
素材上传是异步操作，返回成功不代表素材立即可用
素材规格不符合要求，火山端会拒绝，导致status=2（Failed）
出参示例：

成功：

{
  "requestId": "trace-002",
  "error": null,
  "result": {
    "id": 2001,
    "assetId": "asset-2026XXXXXXXXXX-XXXXX"
  }
}
失败（素材组不归属）：

{
  "requestId": "trace-002",
  "error": {
    "code": 404,
    "message": "素材组不存在或无权限"
  },
  "result": {}
}
失败（groupId无效）：

{
  "requestId": "trace-002",
  "error": {
    "code": 400,
    "message": "groupId必传且必须为正整数"
  },
  "result": {}
}
失败（URL无效）：

{
  "requestId": "trace-002",
  "error": {
    "code": 400,
    "message": "URL格式不正确，必须为HTTP/HTTPS公网URL"
  },
  "result": {}
}
出参字段说明：

字段	类型	说明
result.id	Long	本地数据库主键ID，后续操作使用此ID
result.assetId	string	字节素材ID，用于视频生成引用（格式：asset-xxx）
3.3 更新素材组
接口路径：POST /joycreator/openApi/v1/asset/group/{id}

请求示例：

curl -X POST '{domain}/joycreator/openApi/v1/asset/group/1001' \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer pk-*******' \
  -H 'x-jdcloud-request-id: trace-003' \
  -d '{
    "Name": "new-group-name",
    "Description": "新的描述"
  }'
入参说明：

字段	类型	必填	边界限制	说明
id（路径参数）	Long	是	必须为正整数，且归属于当前API Key	本地素材组ID
Name	string	否	1-64字符	新的素材组名称
Description	string	否	0-300字符	新的素材组描述
入参边界详细说明：

字段	有效范围	无效示例	校验规则
id	正整数且归属当前API Key	null、0、-1、非数字、不归属的ID	路径参数必须为>0的Long，归属校验
Name	1-64字符，非空	""、" "、"超过64字符"	trim后长度1-64，如传则不能为空
Description	0-300字符	"超过300字符"	trim后长度0-300，可为空
出参示例：

成功：

{
  "requestId": "trace-003",
  "error": null,
  "result": {}
}
失败（素材组不归属）：

{
  "requestId": "trace-003",
  "error": {
    "code": 404,
    "message": "素材组不存在或无权限"
  },
  "result": {}
}
业务说明：

仅支持更新Name和Description，其他字段（GroupType等）无法修改
系统校验素材组归属，不归属返回404
3.4 更新素材
接口路径：POST /joycreator/openApi/v1/asset/{id}

请求示例：

curl -X POST '{domain}/joycreator/openApi/v1/asset/2001' \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer pk-*******' \
  -H 'x-jdcloud-request-id: trace-004' \
  -d '{
    "Name": "new-asset-name"
  }'
入参说明：

字段	类型	必填	边界限制	说明
id（路径参数）	Long	是	必须为正整数，且归属于当前API Key	本地素材ID
Name	string	否	0-64字符	新的素材名称
入参边界详细说明：

字段	有效范围	无效示例	校验规则
id	正整数且归属当前API Key	null、0、-1、非数字、不归属的ID	路径参数必须为>0的Long，归属校验
Name	0-64字符	"超过64字符"	trim后长度0-64，可为空
出参示例：

成功：

{
  "requestId": "trace-004",
  "error": null,
  "result": {}
}
失败（素材不归属）：

{
  "requestId": "trace-004",
  "error": {
    "code": 404,
    "message": "素材不存在或无权限"
  },
  "result": {}
}
业务说明：

仅支持更新Name，其他字段（URL、AssetType等）无法修改
如需更换素材内容，请重新上传新素材
3.5 删除素材
接口路径：DELETE /joycreator/openApi/v1/asset/{id}

请求示例：

curl -X DELETE '{domain}/joycreator/openApi/v1/asset/2001' \
  -H 'Authorization: Bearer pk-*******' \
  -H 'x-jdcloud-request-id: trace-005'
入参说明：

字段	类型	必填	边界限制	说明
id（路径参数）	Long	是	必须为正整数，且归属于当前API Key	本地素材ID
入参边界详细说明：

字段	有效范围	无效示例	校验规则
id	正整数且归属当前API Key	null、0、-1、非数字、不归属的ID	路径参数必须为>0的Long，归属校验
出参示例：

成功：

{
  "requestId": "trace-005",
  "error": null,
  "result": {}
}
失败（素材不归属）：

{
  "requestId": "trace-005",
  "error": {
    "code": 404,
    "message": "素材不存在或无权限"
  },
  "result": {}
}
业务说明：

删除素材会同步删除本地数据记录和字节云端素材
删除后无法恢复，需谨慎操作
系统校验素材归属，不归属返回404
3.6 查询素材组详情
接口路径：POST /joycreator/openApi/v1/asset/group/detail/{id}

请求示例：

curl -X POST '{domain}/joycreator/openApi/v1/asset/group/detail/1001' \
  -H 'Authorization: Bearer pk-*******' \
  -H 'x-jdcloud-request-id: trace-006'
入参说明：

字段	类型	必填	边界限制	说明
id（路径参数）	Long	是	必须为正整数，且归属于当前API Key	本地素材组ID
入参边界详细说明：

字段	有效范围	无效示例	校验规则
id	正整数且归属当前API Key	null、0、-1、非数字、不归属的ID	路径参数必须为>0的Long，归属校验
出参示例：

成功：

{
  "requestId": "trace-006",
  "error": null,
  "result": {
    "group": {
      "id": 1001,
      "groupId": "group-2026XXXXXXXX-XXXXX",
      "groupName": "tenant-A-group",
      "groupDesc": "租户A的素材组",
      "groupType": "AIGC",
      "provider": "doubao",
      "pin": "user-pin",
      "appId": "app-001",
      "refType": 1,
      "status": 1,
      "createTime": "2026-04-23T10:00:00",
      "updateTime": "2026-04-23T10:00:00"
    }
  }
}
失败（素材组不归属）：

{
  "requestId": "trace-006",
  "error": {
    "code": 404,
    "message": "素材组不存在或无权限"
  },
  "result": {}
}
出参字段说明：

字段	类型	说明
result.group.id	Long	本地数据库主键ID
result.group.groupId	string	字节素材组ID
result.group.groupName	string	素材组名称
result.group.groupDesc	string	素材组描述
result.group.groupType	string	素材组类型（AIGC）
result.group.provider	string	供应商标识（doubao）
result.group.status	int	状态（1=可用）
result.group.createTime	string	创建时间
result.group.updateTime	string	更新时间
3.7 查询素材详情
接口路径：POST /joycreator/openApi/v1/asset/detail/{id}

请求示例：

curl -X POST '{domain}/joycreator/openApi/v1/asset/detail/2001' \
  -H 'Authorization: Bearer pk-*******' \
  -H 'x-jdcloud-request-id: trace-007'
入参说明：

字段	类型	必填	边界限制	说明
id（路径参数）	Long	是	必须为正整数，且归属于当前API Key	本地素材ID
入参边界详细说明：

字段	有效范围	无效示例	校验规则
id	正整数且归属当前API Key	null、0、-1、非数字、不归属的ID	路径参数必须为>0的Long，归属校验
出参示例：

成功（素材可用）：

{
  "requestId": "trace-007",
  "error": null,
  "result": {
    "asset": {
      "id": 2001,
      "assetId": "asset-2026XXXXXXXXXX-XXXXX",
      "groupId": "group-2026XXXXXXXX-XXXXX",
      "groupName": "tenant-A-group",
      "assetName": "test-face",
      "assetType": "Image",
      "assetUrl": "https://your-cdn.example.com/face.jpg",
      "vendorUrl": "https://ark-media-asset.tos-cn-beijing.volces.com/.../...jpg?X-Tos-...",
      "provider": "doubao",
      "vendorStatus": "Active",
      "status": 1,
      "errorMsg": null,
      "pin": "user-pin",
      "appId": "app-001",
      "refType": 1,
      "createTime": "2026-04-23T10:00:00",
      "updateTime": "2026-04-23T10:05:00"
    }
  }
}
成功（素材处理中）：

{
  "result": {
    "asset": {
      "id": 2001,
      "assetId": "asset-2026XXXX-XXXXX",
      "status": 0,
      "vendorStatus": "Processing",
      "errorMsg": null
    }
  }
}
成功（素材失败）：

{
  "result": {
    "asset": {
      "id": 2001,
      "assetId": "asset-2026XXXX-XXXXX",
      "status": 2,
      "vendorStatus": "Failed",
      "errorMsg": "素材规格不合规：图片尺寸超出限制"
    }
  }
}
失败（素材不归属）：

{
  "requestId": "trace-007",
  "error": {
    "code": 404,
    "message": "素材不存在或无权限"
  },
  "result": {}
}
出参字段说明：

字段	类型	说明
result.asset.id	Long	本地数据库主键ID
result.asset.assetId	string	字节素材ID，用于视频生成引用（格式：asset-xxx）
result.asset.groupId	string	所属字节素材组ID
result.asset.groupName	string	所属素材组名称
result.asset.assetName	string	素材名称
result.asset.assetType	string	素材类型（Image/Video/Audio）
result.asset.assetUrl	string	用户上传的原始URL
result.asset.vendorUrl	string	字节OSS临时签名链接（有效期12小时）
result.asset.provider	string	供应商标识（doubao）
result.asset.vendorStatus	string	字节原始状态（Processing/Active/Failed）
result.asset.status	int	平台状态（0=处理中，1=成功可用，2=失败）
result.asset.errorMsg	string	失败原因（仅失败时有值）
result.asset.createTime	string	创建时间
result.asset.updateTime	string	更新时间
状态说明：

status	vendorStatus	含义	可用于生成	处理建议
0	Processing	火山预处理中	否	继续轮询，建议3秒间隔，最多2分钟
1	Active	处理完成可用	是	可用于视频生成
2	Failed	处理失败	否	查看errorMsg，调整后重新上传
重要说明：

vendorUrl是字节OSS临时签名链接，有效期仅12小时
需要展示素材时，应实时调用此接口获取最新URL，不要长期缓存
素材必须status=1（Active）才能用于视频生成
使用素材生成视频时，使用assetId（格式：asset-xxx）而非id
四、使用素材库调用模型API
4.1 视频生成接口概述
使用素材库素材调用视频生成接口，需使用asset://{assetId}格式引用素材。

视频生成接口路径：POST /joycreator/openApi/submitTask

4.2 请求格式
{
  "apiId": "754",
  "params": {
    "multi_model_url": [
      {
        "media_type": "image",
        "url": "asset://asset-2026XXXXXXXXXX-XXXXX"
      }
    ],
    "prompt": "图片1 中的人物站在海边，夕阳下回眸一笑",
    "model_name": "cinema-generate-2.0",
    "duration": "5",
    "mode": "720p",
    "aspect_ratio": "16:9",
    "generate_audio": true
  }
}
4.3 multi_model_url字段说明
字段	类型	必填	说明
media_type	string	是	素材类型：image/video/audio
url	string	是	素材URL，支持两种格式：
1. 公网HTTP/HTTPS URL
2. 素材库引用：asset://{assetId}
4.4 Prompt素材指代规则（关键）
强制规则：Prompt文本中必须使用"图片1 / 视频1 / 音频1"序号形式指代素材。

multi_model_url数组示例	Prompt写法示例
[image1]	图片1 中的人物站在海边...
[image1, image2]	图片1 的服装搭配 图片2 的脸型...
[video1]	参考 视频1 的动作风格...
[audio1]	配上 音频1 的背景音乐...
[image1, video1, audio1]	图片1 的场景，参考 视频1 的动作，配上 音频1 的旋律...
序号规则：按素材类型分别计数，第一个图片为"图片1"，第二个图片为"图片2"。

错误示例：

❌ "asset-2026xxx 这个人物..." - 火山不会识别Asset ID
❌ "素材库里的人物..." - 必须使用序号形式
五、完整示例：素材库使用全流程
场景：上传人脸素材并生成人物视频
步骤1：创建素材组
curl -X POST 'https://model.jdcloud.com/joycreator/openApi/v1/asset/group/create' \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer pk-abc123' \
  -H 'x-jdcloud-request-id: req-001' \
  -d '{
    "Name": "人物素材组",
    "Description": "用于虚拟人像生成",
    "GroupType": "AIGC"
  }'

# 返回
{
  "requestId": "req-001",
  "error": null,
  "result": {
    "id": 1001,
    "groupId": "group-2026XXXX-XXXXX"
  }
}
重要：保存id（1001），后续操作使用此本地ID。

步骤2：上传人脸素材
curl -X POST 'https://model.jdcloud.com/joycreator/openApi/v1/asset/create' \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer pk-abc123' \
  -H 'x-jdcloud-request-id: req-002' \
  -d '{
    "groupId": 1001,
    "URL": "https://cdn.example.com/face.jpg",
    "AssetType": "Image",
    "Name": "人脸素材"
  }'

# 返回
{
  "requestId": "req-002",
  "error": null,
  "result": {
    "id": 2001,
    "assetId": "asset-2026XXXX-XXXXX"
  }
}
重要：保存assetId（asset-2026XXXX-XXXXX），用于视频生成引用。

步骤3：确认素材状态
curl -X POST 'https://model.jdcloud.com/joycreator/openApi/v1/asset/detail/2001' \
  -H 'Authorization: Bearer pk-abc123' \
  -H 'x-jdcloud-request-id: req-003'

# 返回（处理中）
{
  "result": {
    "asset": {
      "id": 2001,
      "assetId": "asset-2026XXXX-XXXXX",
      "status": 0,
      "vendorStatus": "Processing"
    }
  }
}

# 继续轮询，3秒后再查询

# 返回（处理完成）
{
  "result": {
    "asset": {
      "id": 2001,
      "assetId": "asset-2026XXXX-XXXXX",
      "status": 1,
      "vendorStatus": "Active",
      "vendorUrl": "https://ark-media-asset.tos-cn-beijing.volces.com/..."
    }
  }
}
重要：status=1（Active）才能用于视频生成。

步骤4：使用素材生成视频
curl -X POST 'https://model.jdcloud.com/joycreator/openApi/submitTask' \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer pk-abc123' \
  -H 'x-jdcloud-request-id: req-004' \
  -d '{
    "apiId": "754",
    "params": {
      "multi_model_url": [
        {
          "media_type": "image",
          "url": "asset://asset-2026XXXX-XXXXX"
        }
      ],
      "prompt": "图片1 中的人物在樱花树下漫步，春风拂面，微笑着看向镜头",
      "model_name": "cinema-generate-2.0",
      "duration": "10",
      "mode": "720p",
      "aspect_ratio": "16:9",
      "generate_audio": true
    }
  }'

# 返回
{
  "success": true,
  "genTaskId": "task-2026XXXX"
}
步骤5：查询视频生成结果
curl -X POST 'https://model.jdcloud.com/joycreator/openApi/queryTasKResult' \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer pk-abc123' \
  -d '{
    "genTaskId": "task-2026XXXX"
  }'

# 返回（生成完成）
{
  "result": {
    "status": "SUCCESS",
    "videoUrl": "https://output.example.com/video.mp4",
    "audioUrl": "https://output.example.com/audio.mp3"
  }
}
六、状态与错误码说明
6.1 素材状态对照
status	vendorStatus	含义	可用性
0	Processing	火山预处理中	不可用
1	Active	处理完成	可用
2	Failed	处理失败	不可用
6.2 常见错误码
HTTP状态码	error.code	error.message	原因	解决方案
400	400	Name不能为空	Name字段为空或纯空格	输入有效的素材组名称
400	400	groupId必传且必须为正整数	groupId为空或非数字	传入正确的本地素材组ID（如1001）
400	400	URL格式不正确	URL非HTTP/HTTPS格式	使用公网可访问的HTTP/HTTPS URL
400	400	AssetType不支持	AssetType值不合法	使用Image/Video/Audio
404	404	素材组不存在或无权限	素材组不归属当前API Key	使用自己创建的素材组ID
404	404	素材不存在或无权限	素材不归属当前API Key	使用自己上传的素材ID
429	429	素材库调用次数超限	调用次数超过限额（100次/天）	次日再调用或联系客服提升限额
500	500	素材组创建失败，未返回groupId	字节API异常	检查火山账号配置，联系运维
500	500	素材创建失败	字节API异常	检查素材规格是否符合要求
七、限流说明
B端调用写操作时进行日限流校验：

默认限额：10000次/天
超限返回：HTTP 429，错误信息："素材库调用次数超限"
建议：

合理规划素材上传频率
复用已上传的素材，避免重复上传
如需提升限额，请联系客服申请
八、注意事项
API Key权限：必须使用已开通字节系模型的有效API Key
素材组归属校验：创建素材时系统校验素材组归属，不归属返回404
素材异步处理：上传素材后需等待status变为1（Active）才能使用，建议轮询超时2分钟
URL有效期：vendorUrl仅12小时有效，需展示时实时获取
本地ID使用：后续操作（更新、删除、查询）使用本地数据库主键ID（数字类型）
字节ID用于生成：视频生成时使用assetId（asset-xxx格式）引用
Prompt序号规则：必须使用"图片1/视频1/音频1"形式指代素材
素材规格合规：确保素材符合火山规格限制，否则会处理失败
删除不可恢复：素材删除后无法恢复，需谨慎操作
日调用限额：默认100次/天，超限返回429
九、FAQ
Q1：如何区分本地ID和字节ID？
ID类型	示例	使用场景
本地素材组ID	1001（数字）	创建素材时的groupId参数、更新/删除/查询素材组
字节素材组ID	group-2026XXX（字符串）	仅用于展示或跨系统引用
本地素材ID	2001（数字）	更新/删除/查询素材
字节素材ID	asset-2026XXX（字符串）	视频生成时引用，格式：asset://asset-2026XXX
Q2：素材上传后多久可用？
素材上传是异步操作，火山预处理通常需要几秒到几分钟。建议：

每3秒轮询一次素材详情
轮询超时设置为2分钟
status=1（Active）时才可用于视频生成
Q3：素材处理失败怎么办？
查看errorMsg字段了解失败原因，常见原因：

图片尺寸超出限制（宽高[300,6000]px）
图片宽高比超出限制（[0.4,2.5]）
文件大小超出限制（图片≤30MB）
视频时长超出限制（[2,15]s）
URL不可公网访问
调整素材规格后重新上传。

Q4：能否批量上传素材？
可以。调用限额为10000次/天，可逐个调用创建接口批量上传。火山未提供batch接口。

Q5：素材库素材与公网URL有何区别？
对比项	素材库	公网URL
适用场景	虚拟人像、需复用的素材	临时素材
状态要求	必须Active	无
URL有效期	无需关心（内部引用）	需长期有效
隐私保护	高（临时URL仅12h）	低（URL长期暴露）
复用效率	高（一次上传多次使用）	低（每次传递URL）
建议：虚拟人像素材务必使用素材库入库。

Q6：如何查看素材预览图？
调用素材详情接口，获取vendorUrl字段（字节OSS临时签名链接）。注意：

vendorUrl仅12小时有效
需要展示时实时调用接口获取最新URL
不要长期缓存vendorUrl