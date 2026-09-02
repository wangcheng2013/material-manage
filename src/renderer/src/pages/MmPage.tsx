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
import { DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined, UserOutlined } from '@ant-design/icons'
import type { ModelMaterial, Tag as TagEntity } from '../../../shared/types'
import { ellipsis, formatTime, unwrap, filterSelectOption } from '../utils'
import MasonryLayout from '../components/MasonryLayout'

const { Title, Text, Paragraph, Link } = Typography
const { TextArea } = Input

const IMAGE_FILTERS = [
  { name: '图片', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'] }
]

type PanelMode = 'view' | 'edit' | 'create'

// 封面图：半身照 > 全身照 > 大头照
function coverOf(r: ModelMaterial): string | null {
  return r.half_shot_path || r.full_shot_path || r.head_shot_path || null
}

// 模特素材管理页（瀑布流浏览 + 右侧查看/编辑）
export default function MmPage(): JSX.Element {
  const [list, setList] = useState<ModelMaterial[]>([])
  const [tags, setTags] = useState<TagEntity[]>([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [tagIds, setTagIds] = useState<string[]>([])
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<PanelMode>('view')
  const [current, setCurrent] = useState<ModelMaterial | null>(null)
  const [form] = Form.useForm()

  const loadTags = useCallback(async () => {
    setTags(await unwrap(window.api.tag.list()))
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setList(await unwrap(window.api.mm.list({ keyword: keyword.trim() || undefined, tagIds })))
    } finally {
      setLoading(false)
    }
  }, [keyword, tagIds])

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
    setOpen(true)
  }

  // 打开查看态
  const onOpenView = (record: ModelMaterial): void => {
    setCurrent(record)
    setMode('view')
    form.resetFields()
    setOpen(true)
  }

  // 进入编辑态
  const onEnterEdit = (): void => {
    if (!current) return
    form.setFieldsValue({ ...current, tag_ids: current.tag_ids })
    setMode('edit')
  }

  // 取消编辑
  const onCancelEdit = (): void => {
    if (mode === 'create') {
      onClose()
      return
    }
    form.resetFields()
    setMode('view')
  }

  const mediaSubDir = current && mode !== 'create' ? `mm/${current.id}` : 'mm/tmp'

  // 选择单张图片
  const pickImage = async (
    field:
      | 'full_shot_path'
      | 'half_shot_path'
      | 'head_shot_path'
      | 'head_magic_shot_path'
      | 'multi_views_shot'
      | 'multi_views_magic_shot'
  ): Promise<void> => {
    const res = await unwrap(
      window.api.media.pickAndCopy({ filters: IMAGE_FILTERS, subDir: mediaSubDir })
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
      model_desc: values.model_desc,
      model_prompt: values.model_prompt || null,
      model_comment: values.model_comment || null,
      full_shot_path: values.full_shot_path || null,
      half_shot_path: values.half_shot_path || null,
      head_shot_path: values.head_shot_path || null,
      multi_views_shot: values.multi_views_shot || null,
      head_magic_shot_path: values.head_magic_shot_path || null,
      multi_views_magic_shot: values.multi_views_magic_shot || null,
      tag_ids: values.tag_ids || []
    }
    if (mode === 'edit' && current) {
      const updated = await unwrap(window.api.mm.update(current.id, input))
      message.success('已更新')
      setCurrent(updated)
      setMode('view')
    } else {
      await unwrap(window.api.mm.create(input))
      message.success('已创建')
      onClose()
    }
    await load()
  }

  // 删除
  const onRemove = async (): Promise<void> => {
    if (!current) return
    await unwrap(window.api.mm.remove(current.id))
    message.success('已删除')
    onClose()
    await load()
  }

  // 读取图片比例，撑开卡片高度
  const onImageLoad = (e: SyntheticEvent<HTMLImageElement>): void => {
    const el = e.currentTarget
    const box = el.parentElement
    if (!box || !el.naturalWidth || !el.naturalHeight) return
    box.style.aspectRatio = `${el.naturalWidth} / ${el.naturalHeight}`
  }

  // 渲染单路径媒体行
  const renderPathField = (field: string, label: string, onPick: () => void): JSX.Element => (
    <>
      <Form.Item name={field} hidden>
        <Input />
      </Form.Item>
      <Form.Item label={label}>
        <div className="media-row">
          <Button onClick={onPick}>选择并入库</Button>
          <Form.Item noStyle shouldUpdate>
            {() => {
              const p = form.getFieldValue(field) as string | undefined
              if (!p) return <Text type="secondary">未选择</Text>
              const first = p.split(',')[0]
              return (
                <>
                  <img className="thumb" src={window.api.media.toMediaUrl(first)} alt="" />
                  <Text type="secondary">{ellipsis(p, 36)}</Text>
                  <Button type="link" onClick={() => void unwrap(window.api.media.open(first))}>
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

  const textOrDash = (v: string | null | undefined): string => v?.trim() || '-'
  const cover = current ? coverOf(current) : null
  const isFormMode = mode === 'edit' || mode === 'create'
  const drawerTitle =
    mode === 'create' ? '新建模特素材' : mode === 'edit' ? `编辑 ${current?.id}` : `查看 ${current?.id}`

  const drawerExtra = (
    <Space>
      {mode === 'view' && current && (
        <>
          <Button icon={<EditOutlined />} type="primary" onClick={onEnterEdit}>
            编辑
          </Button>
          <Popconfirm title="确认删除该模特素材？" onConfirm={() => void onRemove()}>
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

  // 查看态展示图片链接
  const renderImageLink = (path: string | null, label: string): JSX.Element => (
    <Descriptions.Item label={label}>
      {path ? (
        <Link onClick={() => void unwrap(window.api.media.open(path.split(',')[0]))}>打开本地文件</Link>
      ) : (
        '-'
      )}
    </Descriptions.Item>
  )

  return (
    <div>
      <div className="toolbar">
        <Title level={4} style={{ margin: 0 }}>
          模特素材
        </Title>
        <Input
          style={{ width: 260 }}
          allowClear
          placeholder="搜索描写 / 标签 / 提示词 / 编号"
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
        <Button onClick={() => void load()}>查询</Button>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={onCreate}>
          新建模特
        </Button>
      </div>

      <Spin spinning={loading}>
        {list.length === 0 && !loading ? (
          <Empty description="暂无模特素材" style={{ marginTop: 64 }} />
        ) : (
          <MasonryLayout
            items={list}
            getKey={(item) => item.id}
            renderItem={(item) => {
              const img = coverOf(item)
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
                    {img ? (
                      <img
                        className="mm-card-cover"
                        src={window.api.media.toMediaUrl(img)}
                        alt={item.id}
                        onLoad={onImageLoad}
                      />
                    ) : (
                      <div className="vt-card-empty">
                        <UserOutlined style={{ fontSize: 28 }} />
                        <span>暂无照片</span>
                      </div>
                    )}
                  </div>
                  <div className="vt-card-meta">
                    <div className="vt-card-id">{item.id}</div>
                    <div className="mm-card-desc">{ellipsis(item.model_desc, 36)}</div>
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
        extra={drawerExtra}
      >
        {mode === 'view' && current && (
          <>
            {cover && (
              <div className="vt-detail-video">
                <img
                  src={window.api.media.toMediaUrl(cover)}
                  alt=""
                  style={{
                    width: '100%',
                    maxHeight: 320,
                    objectFit: 'contain',
                    background: '#f4f6f5',
                    borderRadius: 8
                  }}
                />
              </div>
            )}
            <Descriptions column={1} size="small" labelStyle={{ width: 140, color: '#666' }}>
              <Descriptions.Item label="编号">{current.id}</Descriptions.Item>
              <Descriptions.Item label="模特描写">
                <div style={{ whiteSpace: 'pre-wrap' }}>{textOrDash(current.model_desc)}</div>
              </Descriptions.Item>
              <Descriptions.Item label="详细提示词">
                <div style={{ whiteSpace: 'pre-wrap' }}>{textOrDash(current.model_prompt)}</div>
              </Descriptions.Item>
              <Descriptions.Item label="专业评价">
                <div style={{ whiteSpace: 'pre-wrap' }}>{textOrDash(current.model_comment)}</div>
              </Descriptions.Item>
              <Descriptions.Item label="标签">
                {current.tag_names?.length
                  ? current.tag_names.map((n) => <Tag key={n}>{n}</Tag>)
                  : '-'}
              </Descriptions.Item>
              {renderImageLink(current.half_shot_path, '半身照')}
              {renderImageLink(current.full_shot_path, '全身照')}
              {renderImageLink(current.head_shot_path, '大头照')}
              {renderImageLink(current.multi_views_shot, '多视图')}
              {renderImageLink(current.head_magic_shot_path, '魔改大头照')}
              {renderImageLink(current.multi_views_magic_shot, '魔改多视图')}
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
          <Form form={form} layout="vertical">
            <Form.Item
              name="model_desc"
              label="模特描写"
              rules={[{ required: true, message: '模特描写必填' }]}
            >
              <TextArea rows={3} placeholder="必填" />
            </Form.Item>
            <Form.Item name="model_prompt" label="模特详细提示词">
              <TextArea rows={3} />
            </Form.Item>
            <Form.Item name="model_comment" label="模特专业评价">
              <TextArea rows={2} />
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
            {renderPathField('half_shot_path', '半身照', () => void pickImage('half_shot_path'))}
            {renderPathField('full_shot_path', '全身照', () => void pickImage('full_shot_path'))}
            {renderPathField('head_shot_path', '大头照', () => void pickImage('head_shot_path'))}
            {renderPathField('multi_views_shot', '多视图', () => void pickImage('multi_views_shot'))}
            {renderPathField('head_magic_shot_path', '魔改大头照', () =>
              void pickImage('head_magic_shot_path')
            )}
            {renderPathField('multi_views_magic_shot', '魔改多视图', () =>
              void pickImage('multi_views_magic_shot')
            )}
          </Form>
        )}
      </Drawer>
    </div>
  )
}
