import { useCallback, useEffect, useState, type SyntheticEvent } from 'react'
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
import {
  DeleteOutlined,
  EditOutlined,
  PictureOutlined,
  PlusOutlined,
  SearchOutlined
} from '@ant-design/icons'
import type { PromptAsset, Tag as TagEntity } from '../../../shared/types'
import { ellipsis, filterSelectOption, formatTime, unwrap } from '../utils'
import MasonryLayout from '../components/MasonryLayout'

const { Title, Text, Link } = Typography
const { TextArea } = Input

const VIDEO_FILTERS = [{ name: '视频', extensions: ['mp4', 'mov', 'webm', 'avi', 'mkv'] }]
const IMAGE_FILTERS = [{ name: '图片', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'] }]

type Kind = 'ss' | 'hk'
type PanelMode = 'view' | 'edit' | 'create'

const META: Record<Kind, { title: string; promptLabel: string; mediaDir: string }> = {
  ss: { title: '风格库', promptLabel: '风格核心提示词', mediaDir: 'ss' },
  hk: { title: '勾子库', promptLabel: '勾子核心提示词', mediaDir: 'hk' }
}

// 封面：优先示例图，其次示例视频
function coverOf(item: PromptAsset): { type: 'image' | 'video'; path: string } | null {
  if (item.demo_pic_path) return { type: 'image', path: item.demo_pic_path }
  if (item.demo_video_path) return { type: 'video', path: item.demo_video_path }
  return null
}

// 风格库 / 勾子库管理页（瀑布流）
export default function PromptLibPage({ kind }: { kind: Kind }): JSX.Element {
  const meta = META[kind]
  const api = kind === 'ss' ? window.api.ss : window.api.hk
  const [list, setList] = useState<PromptAsset[]>([])
  const [tags, setTags] = useState<TagEntity[]>([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [tagIds, setTagIds] = useState<string[]>([])
  const [isValid, setIsValid] = useState<number | null>(1)
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<PanelMode>('view')
  const [current, setCurrent] = useState<PromptAsset | null>(null)
  const [form] = Form.useForm()

  const loadTags = useCallback(async () => {
    setTags(await unwrap(window.api.tag.list()))
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setList(
        await unwrap(
          api.list({
            keyword: keyword.trim() || undefined,
            tagIds,
            isValid
          })
        )
      )
    } finally {
      setLoading(false)
    }
  }, [api, keyword, tagIds, isValid])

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
    form.resetFields()
  }

  // 打开新建
  const onCreate = (): void => {
    setCurrent(null)
    setMode('create')
    form.resetFields()
    form.setFieldsValue({ is_valid: 1 })
    setOpen(true)
  }

  // 打开查看
  const onOpenView = (record: PromptAsset): void => {
    setCurrent(record)
    setMode('view')
    setOpen(true)
  }

  // 进入编辑
  const onEnterEdit = (): void => {
    if (!current) return
    form.setFieldsValue({
      ...current,
      tag_ids: current.tag_ids,
      is_valid: current.is_valid === 0 ? 0 : 1
    })
    setMode('edit')
  }

  const mediaSubDir =
    current && mode !== 'create' ? `${meta.mediaDir}/${current.id}` : `${meta.mediaDir}/tmp`

  // 选择媒体文件
  const pickMedia = async (
    field: 'demo_video_path' | 'demo_pic_path',
    video: boolean
  ): Promise<void> => {
    const res = await unwrap(
      window.api.media.pickAndCopy({
        filters: video ? VIDEO_FILTERS : IMAGE_FILTERS,
        subDir: mediaSubDir
      })
    )
    if (res) {
      form.setFieldValue(field, res.relativePath)
      message.success(`已入库：${res.fileName}`)
    }
  }

  // 保存
  const onSubmit = async (): Promise<void> => {
    const values = await form.validateFields()
    const input = {
      name: values.name,
      description: values.description || null,
      main_prompt: values.main_prompt,
      struct_prompt: values.struct_prompt || null,
      main_prompt_en: values.main_prompt_en || null,
      struct_prompt_en: values.struct_prompt_en || null,
      demo_video_path: values.demo_video_path || null,
      demo_pic_path: values.demo_pic_path || null,
      is_valid: values.is_valid === 0 ? 0 : 1,
      tag_ids: values.tag_ids || []
    }
    if (mode === 'edit' && current) {
      const updated = await unwrap(api.update(current.id, input))
      message.success('已更新')
      setCurrent(updated)
      setMode('view')
    } else {
      await unwrap(api.create(input))
      message.success('已创建')
      onClose()
    }
    await load()
  }

  // 删除
  const onRemove = async (): Promise<void> => {
    if (!current) return
    await unwrap(api.remove(current.id))
    message.success('已删除')
    onClose()
    await load()
  }

  // 悬停播放视频
  const onHoverPlay = (e: SyntheticEvent<HTMLVideoElement>): void => {
    void e.currentTarget.play().catch(() => undefined)
  }

  // 离开暂停
  const onHoverStop = (e: SyntheticEvent<HTMLVideoElement>): void => {
    e.currentTarget.pause()
    e.currentTarget.currentTime = 0
  }

  // 图片加载后按真实比例撑开卡片
  const onImageLoad = (e: SyntheticEvent<HTMLImageElement>): void => {
    const el = e.currentTarget
    const box = el.parentElement
    if (!box || !el.naturalWidth || !el.naturalHeight) return
    box.style.aspectRatio = `${el.naturalWidth} / ${el.naturalHeight}`
  }

  const renderPathField = (field: string, label: string, video: boolean): JSX.Element => (
    <>
      <Form.Item name={field} hidden>
        <Input />
      </Form.Item>
      <Form.Item label={label}>
        <div className="media-row">
          <Button onClick={() => void pickMedia(field as 'demo_video_path' | 'demo_pic_path', video)}>
            选择并入库
          </Button>
          <Form.Item noStyle shouldUpdate>
            {() => {
              const p = form.getFieldValue(field) as string | undefined
              if (!p) return <Text type="secondary">未选择</Text>
              return (
                <>
                  {video ? (
                    <Text type="secondary">{ellipsis(p, 28)}</Text>
                  ) : (
                    <img className="thumb" src={window.api.media.toMediaUrl(p)} alt="" />
                  )}
                  <Button type="link" onClick={() => void unwrap(window.api.media.open(p))}>
                    打开
                  </Button>
                  <Button type="link" danger onClick={() => form.setFieldValue(field, null)}>
                    清除
                  </Button>
                </>
              )
            }}
          </Form.Item>
        </div>
      </Form.Item>
    </>
  )

  const isFormMode = mode === 'edit' || mode === 'create'
  const drawerTitle =
    mode === 'create'
      ? `新建${meta.title}`
      : mode === 'edit'
        ? `编辑 ${current?.id}`
        : `查看 ${current?.id}`

  return (
    <div>
      <div className="toolbar">
        <Title level={4} style={{ margin: 0 }}>
          {meta.title}
        </Title>
        <Input
          style={{ width: 240 }}
          allowClear
          placeholder="搜索名称 / 提示词 / 标签 / 编号"
          prefix={<SearchOutlined />}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onPressEnter={() => void load()}
        />
        <Select
          allowClear
          placeholder="有效状态"
          style={{ width: 120 }}
          value={isValid}
          onChange={(v) => setIsValid(v === undefined ? null : v)}
          options={[
            { value: 1, label: '有效' },
            { value: 0, label: '无效' }
          ]}
        />
        <Select
          mode="multiple"
          allowClear
          showSearch
          placeholder="按标签筛选"
          style={{ minWidth: 180 }}
          value={tagIds}
          onChange={setTagIds}
          options={tags.map((t) => ({ value: t.id, label: t.name }))}
          filterOption={filterSelectOption}
          optionFilterProp="label"
          maxTagCount="responsive"
        />
        <Button onClick={() => void load()}>查询</Button>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={onCreate}>
          新建
        </Button>
      </div>

      <Spin spinning={loading}>
        {list.length === 0 && !loading ? (
          <Empty description={`暂无${meta.title}内容`} style={{ marginTop: 64 }} />
        ) : (
          <MasonryLayout
            items={list}
            getKey={(item) => item.id}
            renderItem={(item) => {
              const cover = coverOf(item)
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
                  <div className="vt-card-media">
                    {cover?.type === 'image' ? (
                      <img
                        className="mm-card-cover"
                        src={window.api.media.toMediaUrl(cover.path)}
                        alt={item.name || item.id}
                        onLoad={onImageLoad}
                      />
                    ) : cover?.type === 'video' ? (
                      <video
                        src={window.api.media.toMediaUrl(cover.path)}
                        muted
                        loop
                        playsInline
                        preload="metadata"
                        onMouseEnter={onHoverPlay}
                        onMouseLeave={onHoverStop}
                      />
                    ) : (
                      <div className="vt-card-empty">
                        <PictureOutlined style={{ fontSize: 28 }} />
                        <span>暂无预览</span>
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
                    <div className="mm-card-desc">{ellipsis(item.name || item.main_prompt, 36)}</div>
                    {item.tag_names?.length > 0 && (
                      <div className="vt-card-tags">
                        {item.tag_names.slice(0, 3).map((n) => (
                          <Tag key={n}>{n}</Tag>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            }}
          />
        )}
      </Spin>

      <Drawer
        title={drawerTitle}
        width={640}
        open={open}
        onClose={onClose}
        destroyOnClose
        extra={
          <Space>
            {mode === 'view' && current && (
              <>
                <Button icon={<EditOutlined />} type="primary" onClick={onEnterEdit}>
                  编辑
                </Button>
                <Popconfirm title="确认删除？" onConfirm={() => void onRemove()}>
                  <Button danger icon={<DeleteOutlined />}>
                    删除
                  </Button>
                </Popconfirm>
              </>
            )}
            {isFormMode && (
              <>
                <Button onClick={mode === 'create' ? onClose : () => setMode('view')}>取消</Button>
                <Button type="primary" onClick={() => void onSubmit()}>
                  保存
                </Button>
              </>
            )}
          </Space>
        }
      >
        {mode === 'view' && current && (
          <>
            {current.demo_pic_path && (
              <img
                src={window.api.media.toMediaUrl(current.demo_pic_path)}
                alt=""
                style={{
                  width: '100%',
                  maxHeight: 240,
                  objectFit: 'contain',
                  marginBottom: 12,
                  background: '#f4f6f5',
                  borderRadius: 8
                }}
              />
            )}
            {current.demo_video_path && (
              <video
                src={window.api.media.toMediaUrl(current.demo_video_path)}
                controls
                style={{ width: '100%', maxHeight: 240, marginBottom: 12 }}
              />
            )}
            <Descriptions column={1} size="small" labelStyle={{ width: 160, color: '#666' }}>
              <Descriptions.Item label="编号">{current.id}</Descriptions.Item>
              <Descriptions.Item label="名称">{current.name || '-'}</Descriptions.Item>
              <Descriptions.Item label="描述">
                <div style={{ whiteSpace: 'pre-wrap' }}>{current.description || '-'}</div>
              </Descriptions.Item>
              <Descriptions.Item label="状态">
                {current.is_valid === 0 ? '无效' : '有效'}
              </Descriptions.Item>
              <Descriptions.Item label="核心提示词">
                <div style={{ whiteSpace: 'pre-wrap' }}>{current.main_prompt}</div>
              </Descriptions.Item>
              <Descriptions.Item label="引导提示词">
                <div style={{ whiteSpace: 'pre-wrap' }}>{current.struct_prompt || '-'}</div>
              </Descriptions.Item>
              <Descriptions.Item label="核心提示词_英文版">
                <div style={{ whiteSpace: 'pre-wrap' }}>{current.main_prompt_en || '-'}</div>
              </Descriptions.Item>
              <Descriptions.Item label="引导提示词_英文版">
                <div style={{ whiteSpace: 'pre-wrap' }}>{current.struct_prompt_en || '-'}</div>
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
              <Descriptions.Item label="示例图片">
                {current.demo_pic_path ? (
                  <Link onClick={() => void unwrap(window.api.media.open(current.demo_pic_path!))}>
                    打开本地文件
                  </Link>
                ) : (
                  '-'
                )}
              </Descriptions.Item>
              <Descriptions.Item label="创建时间">{formatTime(current.create_time)}</Descriptions.Item>
              <Descriptions.Item label="修改时间">{formatTime(current.modify_time)}</Descriptions.Item>
            </Descriptions>
          </>
        )}

        {isFormMode && (
          <Form form={form} layout="vertical" initialValues={{ is_valid: 1 }}>
            <Form.Item name="name" label="名称" rules={[{ required: true, message: '名称必填' }]}>
              <Input />
            </Form.Item>
            <Form.Item name="description" label="描述">
              <TextArea rows={2} />
            </Form.Item>
            <Form.Item
              name="main_prompt"
              label={meta.promptLabel}
              rules={[{ required: true, message: '核心提示词必填' }]}
            >
              <TextArea rows={4} />
            </Form.Item>
            <Form.Item name="struct_prompt" label="引导提示词">
              <TextArea rows={3} />
            </Form.Item>
            <Form.Item name="main_prompt_en" label="核心提示词_英文版">
              <TextArea rows={3} />
            </Form.Item>
            <Form.Item name="struct_prompt_en" label="引导提示词_英文版">
              <TextArea rows={3} />
            </Form.Item>
            <Form.Item name="is_valid" label="是否有效">
              <Select
                options={[
                  { value: 1, label: '有效' },
                  { value: 0, label: '无效' }
                ]}
              />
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
            {renderPathField('demo_video_path', '示例视频', true)}
            {renderPathField('demo_pic_path', '示例图片', false)}
          </Form>
        )}
      </Drawer>
    </div>
  )
}
