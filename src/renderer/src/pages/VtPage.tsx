import { useCallback, useEffect, useState, type MouseEvent, type SyntheticEvent } from 'react'
import {
  Button,
  Descriptions,
  Drawer,
  Empty,
  Form,
  Input,
  Popconfirm,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
  message
} from 'antd'
import { CopyOutlined, DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined, VideoCameraOutlined } from '@ant-design/icons'
import type { Tag as TagEntity, VtTemplate } from '../../../shared/types'
import { formatTime, unwrap, filterSelectOption, probeVideoSize, formatVideoDuration, vtPreviewAspect } from '../utils'
import MasonryLayout from '../components/MasonryLayout'

const { Title, Text, Paragraph, Link } = Typography
const { TextArea } = Input

const VIDEO_FILTERS = [{ name: '视频', extensions: ['mp4', 'mov', 'webm', 'avi', 'mkv'] }]

type PanelMode = 'view' | 'edit' | 'create'

// 视频模板管理页（瀑布流浏览 + 右侧查看/编辑）
export default function VtPage(): JSX.Element {
  const [list, setList] = useState<VtTemplate[]>([])
  const [tags, setTags] = useState<TagEntity[]>([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [tagIds, setTagIds] = useState<string[]>([])
  const [isValidFilter, setIsValidFilter] = useState<number | 'all'>(1)
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<PanelMode>('view')
  const [current, setCurrent] = useState<VtTemplate | null>(null)
  const [draftId, setDraftId] = useState<string | null>(null)
  const [form] = Form.useForm()

  const loadTags = useCallback(async () => {
    setTags(await unwrap(window.api.tag.list()))
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setList(
        await unwrap(
          window.api.vt.list({
            keyword: keyword.trim() || undefined,
            tagIds,
            isValid: isValidFilter === 'all' ? null : isValidFilter
          })
        )
      )
    } finally {
      setLoading(false)
    }
  }, [keyword, tagIds, isValidFilter])

  useEffect(() => {
    void loadTags()
  }, [loadTags])

  useEffect(() => {
    void load()
  }, [load])

  // 关闭面板
  const onClose = (): void => {
    setOpen(false)
    setMode('view')
    setCurrent(null)
    setDraftId(null)
    form.resetFields()
  }

  // 打开新建（直接进入编辑态，默认有效）
  const onCreate = (): void => {
    setCurrent(null)
    setMode('create')
    setDraftId(crypto.randomUUID())
    form.resetFields()
    form.setFieldsValue({ is_valid: 1, has_model: 0 })
    setOpen(true)
  }

  // 打开查看态
  const onOpenView = (record: VtTemplate): void => {
    setCurrent(record)
    setMode('view')
    form.resetFields()
    setOpen(true)
  }

  // 根据表单中的视频路径重新解析分辨率与时长（不可手填）
  const refillVideoSizes = async (): Promise<void> => {
    const demoPath = form.getFieldValue('demo_video_path') as string | null | undefined
    const sourcePath = form.getFieldValue('source_video_path') as string | null | undefined
    const updates: Record<string, number | null> = {
      demo_video_width: null,
      demo_video_height: null,
      demo_video_duration: null,
      source_video_width: null,
      source_video_height: null,
      source_video_duration: null
    }
    if (demoPath) {
      const size = await probeVideoSize(window.api.media.toMediaUrl(demoPath))
      updates.demo_video_width = size.width
      updates.demo_video_height = size.height
      updates.demo_video_duration = size.duration
    }
    if (sourcePath) {
      const size = await probeVideoSize(window.api.media.toMediaUrl(sourcePath))
      updates.source_video_width = size.width
      updates.source_video_height = size.height
      updates.source_video_duration = size.duration
    }
    form.setFieldsValue(updates)
  }

  // 进入编辑态：填充字段并重新解析分辨率与时长
  const onEnterEdit = (): void => {
    if (!current) return
    form.setFieldsValue({
      ...current,
      tag_ids: current.tag_ids,
      demo_video_width: null,
      demo_video_height: null,
      demo_video_duration: null,
      source_video_width: null,
      source_video_height: null,
      source_video_duration: null
    })
    setMode('edit')
    void refillVideoSizes()
  }

  // 复制为新建：预填信息，不复制分辨率/时长，保存前/进入后按视频重算
  const onCopyCreate = (): void => {
    if (!current) return
    form.setFieldsValue({
      main_prompt: current.main_prompt,
      struct_prompt: current.struct_prompt,
      main_prompt_en: current.main_prompt_en,
      struct_prompt_en: current.struct_prompt_en,
      demo_video_path: current.demo_video_path,
      demo_video_width: null,
      demo_video_height: null,
      demo_video_duration: null,
      vt_source: current.vt_source,
      source_site: current.source_site,
      source_prompt: current.source_prompt,
      source_url: current.source_url,
      source_video_path: current.source_video_path,
      source_video_width: null,
      source_video_height: null,
      source_video_duration: null,
      is_valid: current.is_valid === 0 ? 0 : 1,
      has_model: current.has_model === 1 ? 1 : 0,
      tag_ids: current.tag_ids
    })
    setCurrent(null)
    setDraftId(crypto.randomUUID())
    setMode('create')
    void refillVideoSizes()
  }

  // 从编辑退回查看
  const onCancelEdit = (): void => {
    if (mode === 'create') {
      onClose()
      return
    }
    form.resetFields()
    setMode('view')
  }

  // 选择并复制视频（规范命名 + 探测分辨率与时长）
  const pickVideo = async (field: 'demo_video_path' | 'source_video_path'): Promise<void> => {
    const role = field === 'demo_video_path' ? 'demo' : 'source'
    const widthField = role === 'demo' ? 'demo_video_width' : 'source_video_width'
    const heightField = role === 'demo' ? 'demo_video_height' : 'source_video_height'
    const durationField = role === 'demo' ? 'demo_video_duration' : 'source_video_duration'
    const res = await unwrap(
      window.api.media.pickVtVideo({
        role,
        vtId: current?.id,
        draftId: current ? undefined : draftId ?? undefined,
        filters: VIDEO_FILTERS
      })
    )
    if (!res) return
    const size = await probeVideoSize(window.api.media.toMediaUrl(res.relativePath))
    form.setFieldsValue({
      [field]: res.relativePath,
      [widthField]: size.width,
      [heightField]: size.height,
      [durationField]: size.duration
    })
    message.success(`已入库：${res.fileName}`)
  }

  // 清除已选视频及分辨率、时长
  const clearVideo = (field: 'demo_video_path' | 'source_video_path'): void => {
    const role = field === 'demo_video_path' ? 'demo' : 'source'
    const widthField = role === 'demo' ? 'demo_video_width' : 'source_video_width'
    const heightField = role === 'demo' ? 'demo_video_height' : 'source_video_height'
    const durationField = role === 'demo' ? 'demo_video_duration' : 'source_video_duration'
    form.setFieldsValue({
      [field]: null,
      [widthField]: null,
      [heightField]: null,
      [durationField]: null
    })
  }

  // 保存
  const onSubmit = async (): Promise<void> => {
    const values = await form.validateFields()
    const input = {
      main_prompt: values.main_prompt,
      struct_prompt: values.struct_prompt || null,
      main_prompt_en: values.main_prompt_en || null,
      struct_prompt_en: values.struct_prompt_en || null,
      demo_video_path: values.demo_video_path || null,
      demo_video_width: values.demo_video_width ?? null,
      demo_video_height: values.demo_video_height ?? null,
      demo_video_duration: values.demo_video_duration ?? null,
      vt_source: values.vt_source || null,
      source_site: values.source_site || null,
      source_prompt: values.source_prompt || null,
      source_url: values.source_url || null,
      source_video_path: values.source_video_path || null,
      source_video_width: values.source_video_width ?? null,
      source_video_height: values.source_video_height ?? null,
      source_video_duration: values.source_video_duration ?? null,
      is_valid: values.is_valid === 0 ? 0 : 1,
      has_model: values.has_model === 1 ? 1 : 0,
      tag_ids: values.tag_ids || []
    }
    if (mode === 'edit' && current) {
      const updated = await unwrap(window.api.vt.update(current.id, input))
      message.success('已更新')
      setCurrent(updated)
      setMode('view')
    } else {
      await unwrap(window.api.vt.create(input))
      message.success('已创建')
      onClose()
    }
    await load()
  }

  // 删除
  const onRemove = async (): Promise<void> => {
    if (!current) return
    await unwrap(window.api.vt.remove(current.id))
    message.success('已删除')
    onClose()
    await load()
  }

  // 悬停播放预览
  const onHoverPlay = (e: MouseEvent<HTMLVideoElement>): void => {
    void e.currentTarget.play().catch(() => undefined)
  }

  // 离开暂停并回到首帧
  const onHoverStop = (e: MouseEvent<HTMLVideoElement>): void => {
    e.currentTarget.pause()
    e.currentTarget.currentTime = 0
  }

  // 读取视频比例，撑开卡片高度
  const onVideoMeta = (e: SyntheticEvent<HTMLVideoElement>): void => {
    const el = e.currentTarget
    const box = el.parentElement
    if (!box || !el.videoWidth || !el.videoHeight) return
    box.style.aspectRatio = `${el.videoWidth} / ${el.videoHeight}`
  }

  const isFormMode = mode === 'edit' || mode === 'create'
  const drawerTitle =
    mode === 'create'
      ? '新建视频模板'
      : mode === 'edit'
        ? `编辑 ${current?.id}`
        : `查看 ${current?.id}`

  // 顶部操作按钮
  const drawerExtra = (
    <Space>
      {mode === 'view' && current && (
        <>
          <Button icon={<EditOutlined />} type="primary" onClick={onEnterEdit}>
            编辑
          </Button>
          <Button icon={<CopyOutlined />} onClick={onCopyCreate}>
            复制
          </Button>
          <Popconfirm title="确认删除该视频模板？" onConfirm={() => void onRemove()}>
            <Button danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </>
      )}
      {isFormMode && (
        <>
          <Button onClick={onCancelEdit}>{mode === 'create' ? '取消' : '取消编辑'}</Button>
          <Button type="primary" onClick={() => void onSubmit()}>
            保存
          </Button>
        </>
      )}
    </Space>
  )

  // 查看态字段文本
  const textOrDash = (v: string | null | undefined): string => v?.trim() || '-'

  return (
    <div>
      <div className="toolbar">
        <Title level={4} style={{ margin: 0 }}>
          视频模板
        </Title>
        <Input
          style={{ width: 260 }}
          allowClear
          placeholder="搜索提示词 / 标签 / 来源 / 编号"
          prefix={<SearchOutlined />}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onPressEnter={() => void load()}
        />
        <Select
          mode="multiple"
          allowClear
          showSearch
          placeholder="按标签筛选"
          style={{ minWidth: 220 }}
          value={tagIds}
          onChange={setTagIds}
          options={tags.map((t) => ({ value: t.id, label: t.name }))}
          filterOption={filterSelectOption}
          optionFilterProp="label"
          maxTagCount="responsive"
        />
        <Select
          style={{ width: 120 }}
          value={isValidFilter}
          onChange={setIsValidFilter}
          options={[
            { value: 1, label: '有效' },
            { value: 0, label: '无效' },
            { value: 'all', label: '全部' }
          ]}
        />
        <Button onClick={() => void load()}>查询</Button>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={onCreate}>
          新建模板
        </Button>
      </div>

      <Spin spinning={loading}>
        {list.length === 0 && !loading ? (
          <Empty description="暂无视频模板" style={{ marginTop: 64 }} />
        ) : (
          <MasonryLayout
            items={list}
            getKey={(item) => item.id}
            renderItem={(item) => {
              const aspect = vtPreviewAspect(item)
              return (
              <div
                className="vt-card"
                onClick={() => onOpenView(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onOpenView(item)
                }}
              >
                <div className="vt-card-media" style={aspect ? { aspectRatio: aspect } : undefined}>
                  {item.demo_video_path || item.source_video_path ? (
                    <video
                      src={window.api.media.toMediaUrl(
                        (item.demo_video_path || item.source_video_path)!
                      )}
                      muted
                      loop
                      playsInline
                      preload="metadata"
                      onLoadedMetadata={aspect ? undefined : onVideoMeta}
                      onMouseEnter={onHoverPlay}
                      onMouseLeave={onHoverStop}
                    />
                  ) : (
                    <div className="vt-card-empty">
                      <VideoCameraOutlined style={{ fontSize: 28 }} />
                      <span>暂无视频</span>
                    </div>
                  )}
                </div>
                <div className="vt-card-meta">
                  <div className="vt-card-id">
                    {item.id}
                    {item.is_valid === 0 && (
                      <Tag color="default" style={{ marginLeft: 6 }}>
                        无效
                      </Tag>
                    )}
                  </div>
                  {item.tag_names?.length > 0 && (
                    <div className="vt-card-tags">
                      {item.tag_names.slice(0, 3).map((n) => (
                        <Tag key={n}>{n}</Tag>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}}
          />
        )}
      </Spin>

      <Drawer
        title={drawerTitle}
        width={640}
        open={open}
        onClose={onClose}
        destroyOnClose
        extra={drawerExtra}
      >
        {mode === 'view' && current && (
          <>
            {(current.demo_video_path || current.source_video_path) && (
              <div
                className={
                  current.demo_video_path && current.source_video_path
                    ? 'vt-detail-videos vt-detail-videos-dual'
                    : 'vt-detail-videos'
                }
              >
                {current.demo_video_path && (
                  <div className="vt-detail-video">
                    <div className="vt-detail-video-label">示例视频</div>
                    <video
                      src={window.api.media.toMediaUrl(current.demo_video_path)}
                      controls
                      preload="metadata"
                    />
                    {(current.demo_video_width ||
                      current.demo_video_height ||
                      current.demo_video_duration) && (
                      <Paragraph type="secondary" style={{ marginTop: 6, marginBottom: 0 }}>
                        {[
                          current.demo_video_width || current.demo_video_height
                            ? `${current.demo_video_width} × ${current.demo_video_height}`
                            : null,
                          current.demo_video_duration
                            ? formatVideoDuration(current.demo_video_duration)
                            : null
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Paragraph>
                    )}
                  </div>
                )}
                {current.source_video_path && (
                  <div className="vt-detail-video">
                    <div className="vt-detail-video-label">来源视频</div>
                    <video
                      src={window.api.media.toMediaUrl(current.source_video_path)}
                      controls
                      preload="metadata"
                    />
                    {(current.source_video_width ||
                      current.source_video_height ||
                      current.source_video_duration) && (
                      <Paragraph type="secondary" style={{ marginTop: 6, marginBottom: 0 }}>
                        {[
                          current.source_video_width || current.source_video_height
                            ? `${current.source_video_width} × ${current.source_video_height}`
                            : null,
                          current.source_video_duration
                            ? formatVideoDuration(current.source_video_duration)
                            : null
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Paragraph>
                    )}
                  </div>
                )}
              </div>
            )}
            <Descriptions column={1} size="small" labelStyle={{ width: 140, color: '#666' }}>
              <Descriptions.Item label="编号">{current.id}</Descriptions.Item>
              <Descriptions.Item label="是否有效">
                {current.is_valid === 0 ? '无效' : '有效'}
              </Descriptions.Item>
              <Descriptions.Item label="是否含模特">
                {current.has_model === 1 ? '含模特' : '不含模特'}
              </Descriptions.Item>
              <Descriptions.Item label="核心提示词">
                <div style={{ whiteSpace: 'pre-wrap' }}>{textOrDash(current.main_prompt)}</div>
              </Descriptions.Item>
              <Descriptions.Item label="引导提示词">
                <div style={{ whiteSpace: 'pre-wrap' }}>{textOrDash(current.struct_prompt)}</div>
              </Descriptions.Item>
              <Descriptions.Item label="核心提示词（英文）">
                <div style={{ whiteSpace: 'pre-wrap' }}>{textOrDash(current.main_prompt_en)}</div>
              </Descriptions.Item>
              <Descriptions.Item label="引导提示词_英文版">
                <div style={{ whiteSpace: 'pre-wrap' }}>{textOrDash(current.struct_prompt_en)}</div>
              </Descriptions.Item>
              <Descriptions.Item label="标签">
                {current.tag_names?.length
                  ? current.tag_names.map((n) => <Tag key={n}>{n}</Tag>)
                  : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="示例视频">
                {current.demo_video_path ? (
                  <Link onClick={() => void unwrap(window.api.media.open(current.demo_video_path!))}>
                    打开本地文件
                  </Link>
                ) : (
                  '-'
                )}
              </Descriptions.Item>
              <Descriptions.Item label="示例视频时长">
                {formatVideoDuration(current.demo_video_duration)}
              </Descriptions.Item>
              <Descriptions.Item label="VT来源">{textOrDash(current.vt_source)}</Descriptions.Item>
              <Descriptions.Item label="来源网站">{textOrDash(current.source_site)}</Descriptions.Item>
              <Descriptions.Item label="来源视频提示词">
                <div style={{ whiteSpace: 'pre-wrap' }}>{textOrDash(current.source_prompt)}</div>
              </Descriptions.Item>
              <Descriptions.Item label="来源视频网址">
                {current.source_url ? (
                  <Link href={current.source_url} target="_blank">
                    {current.source_url}
                  </Link>
                ) : (
                  '-'
                )}
              </Descriptions.Item>
              <Descriptions.Item label="来源视频">
                {current.source_video_path ? (
                  <Link
                    onClick={() => void unwrap(window.api.media.open(current.source_video_path!))}
                  >
                    打开本地文件
                  </Link>
                ) : (
                  '-'
                )}
              </Descriptions.Item>
              <Descriptions.Item label="来源视频时长">
                {formatVideoDuration(current.source_video_duration)}
              </Descriptions.Item>
              <Descriptions.Item label="创建时间">
                {formatTime(current.create_time)}
              </Descriptions.Item>
              <Descriptions.Item label="修改时间">
                {formatTime(current.modify_time)}
              </Descriptions.Item>
            </Descriptions>
          </>
        )}

        {isFormMode && (
          <Form form={form} layout="vertical" initialValues={{ is_valid: 1, has_model: 0 }}>
            <Form.Item
              name="main_prompt"
              label="VT核心提示词"
              rules={[{ required: true, message: '核心提示词必填' }]}
            >
              <TextArea rows={3} placeholder="必填" />
            </Form.Item>
            <Form.Item name="is_valid" label="是否有效" rules={[{ required: true }]}>
              <Select
                options={[
                  { value: 1, label: '有效' },
                  { value: 0, label: '无效' }
                ]}
              />
            </Form.Item>
            <Form.Item name="has_model" label="是否含模特" rules={[{ required: true }]}>
              <Select
                options={[
                  { value: 0, label: '不含模特' },
                  { value: 1, label: '含模特' }
                ]}
              />
            </Form.Item>
            <Form.Item name="struct_prompt" label="VT引导提示词">
              <TextArea rows={3} placeholder="可含 {product}、{model}、{scene}" />
            </Form.Item>
            <Form.Item name="main_prompt_en" label="核心提示词（英文）">
              <TextArea rows={2} />
            </Form.Item>
            <Form.Item name="struct_prompt_en" label="引导提示词_英文版">
              <TextArea rows={2} placeholder="可含 {product}、{model}、{scene}" />
            </Form.Item>
            <Form.Item name="tag_ids" label="标签">
              <Select
                mode="multiple"
                allowClear
                showSearch
                placeholder="选择标签"
                options={tags.map((t) => ({ value: t.id, label: t.name }))}
                filterOption={filterSelectOption}
                optionFilterProp="label"
              />
            </Form.Item>
            <Form.Item name="demo_video_path" hidden>
              <Input />
            </Form.Item>
            <Form.Item name="demo_video_width" hidden>
              <Input />
            </Form.Item>
            <Form.Item name="demo_video_height" hidden>
              <Input />
            </Form.Item>
            <Form.Item name="demo_video_duration" hidden>
              <Input />
            </Form.Item>
            <Form.Item label="示例视频">
              <div className="media-row">
                <Button onClick={() => void pickVideo('demo_video_path')}>选择并入库</Button>
                <Form.Item noStyle shouldUpdate>
                  {() => {
                    const p = form.getFieldValue('demo_video_path') as string | undefined
                    return p ? (
                      <>
                        <Text type="secondary">{p}</Text>
                        <Button type="link" onClick={() => void unwrap(window.api.media.open(p))}>
                          打开
                        </Button>
                        <Button
                          type="link"
                          danger
                          onClick={() => clearVideo('demo_video_path')}
                        >
                          清除
                        </Button>
                      </>
                    ) : (
                      <Text type="secondary">未选择</Text>
                    )
                  }}
                </Form.Item>
              </div>
            </Form.Item>
            <Form.Item name="vt_source" label="VT来源">
              <Input />
            </Form.Item>
            <Form.Item name="source_site" label="来源网站">
              <Input />
            </Form.Item>
            <Form.Item name="source_prompt" label="来源视频提示词">
              <TextArea rows={2} />
            </Form.Item>
            <Form.Item name="source_url" label="来源视频网址">
              <Input />
            </Form.Item>
            <Form.Item name="source_video_path" hidden>
              <Input />
            </Form.Item>
            <Form.Item name="source_video_width" hidden>
              <Input />
            </Form.Item>
            <Form.Item name="source_video_height" hidden>
              <Input />
            </Form.Item>
            <Form.Item name="source_video_duration" hidden>
              <Input />
            </Form.Item>
            <Form.Item label="来源视频">
              <div className="media-row">
                <Button onClick={() => void pickVideo('source_video_path')}>选择并入库</Button>
                <Form.Item noStyle shouldUpdate>
                  {() => {
                    const p = form.getFieldValue('source_video_path') as string | undefined
                    return p ? (
                      <>
                        <Text type="secondary">{p}</Text>
                        <Button type="link" onClick={() => void unwrap(window.api.media.open(p))}>
                          打开
                        </Button>
                        <Button
                          type="link"
                          danger
                          onClick={() => clearVideo('source_video_path')}
                        >
                          清除
                        </Button>
                      </>
                    ) : (
                      <Text type="secondary">未选择</Text>
                    )
                  }}
                </Form.Item>
              </div>
            </Form.Item>
          </Form>
        )}
      </Drawer>
    </div>
  )
}
