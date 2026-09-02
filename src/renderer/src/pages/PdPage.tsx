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
  PlusOutlined,
  SearchOutlined,
  ShoppingOutlined
} from '@ant-design/icons'
import type { ProductMaterial, Tag as TagEntity } from '../../../shared/types'
import { ellipsis, formatTime, unwrap, filterSelectOption } from '../utils'
import MasonryLayout from '../components/MasonryLayout'

const { Title, Text, Link } = Typography
const { TextArea } = Input

const IMAGE_FILTERS = [
  { name: '图片', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'] }
]

type PanelMode = 'view' | 'edit' | 'create'

type ImageField =
  | 'sku_full_path'
  | 'sku_log_path'
  | 'sku_material_path'
  | 'sku_single_path_1'
  | 'sku_single_path_2'
  | 'sku_single_path_3'
  | 'sku_single_path_4'
  | 'sku_single_path_5'
  | 'sku_single_path_6'
  | 'sku_single_path_7'
  | 'sku_single_path_8'

const IMAGE_FIELDS: { field: ImageField; label: string }[] = [
  { field: 'sku_full_path', label: '商品全图' },
  { field: 'sku_log_path', label: '商品 LOGO' },
  { field: 'sku_material_path', label: '材质图' },
  { field: 'sku_single_path_1', label: '素材图一' },
  { field: 'sku_single_path_2', label: '素材图二' },
  { field: 'sku_single_path_3', label: '素材图三' },
  { field: 'sku_single_path_4', label: '素材图四' },
  { field: 'sku_single_path_5', label: '素材图五' },
  { field: 'sku_single_path_6', label: '素材图六' },
  { field: 'sku_single_path_7', label: '素材图七' },
  { field: 'sku_single_path_8', label: '素材图八' }
]

// 封面优先全图，否则取首张有图字段
function coverOf(r: ProductMaterial): string | null {
  for (const { field } of IMAGE_FIELDS) {
    if (r[field]) return r[field]
  }
  return null
}

// 商品素材管理页
export default function PdPage(): JSX.Element {
  const [list, setList] = useState<ProductMaterial[]>([])
  const [tags, setTags] = useState<TagEntity[]>([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [tagIds, setTagIds] = useState<string[]>([])
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<PanelMode>('view')
  const [current, setCurrent] = useState<ProductMaterial | null>(null)
  const [form] = Form.useForm()

  const loadTags = useCallback(async () => {
    setTags(await unwrap(window.api.tag.list()))
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setList(await unwrap(window.api.pd.list({ keyword: keyword.trim() || undefined, tagIds })))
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

  // 打开查看
  const onOpenView = (record: ProductMaterial): void => {
    setCurrent(record)
    setMode('view')
    form.resetFields()
    setOpen(true)
  }

  // 进入编辑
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

  const mediaSubDir = current && mode !== 'create' ? `pd/${current.id}` : 'pd/tmp'

  // 选择图片并入库
  const pickImage = async (field: ImageField): Promise<void> => {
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
      sku_name: values.sku_name,
      sku_sellpoint: values.sku_sellpoint || null,
      sku_user: values.sku_user || null,
      sku_space: values.sku_space || null,
      sku_material: values.sku_material || null,
      sku_full_path: values.sku_full_path || null,
      sku_log_path: values.sku_log_path || null,
      sku_material_path: values.sku_material_path || null,
      sku_single_path_1: values.sku_single_path_1 || null,
      sku_single_path_2: values.sku_single_path_2 || null,
      sku_single_path_3: values.sku_single_path_3 || null,
      sku_single_path_4: values.sku_single_path_4 || null,
      sku_single_path_5: values.sku_single_path_5 || null,
      sku_single_path_6: values.sku_single_path_6 || null,
      sku_single_path_7: values.sku_single_path_7 || null,
      sku_single_path_8: values.sku_single_path_8 || null,
      comment: values.comment || null,
      tag_ids: values.tag_ids || []
    }
    if (mode === 'edit' && current) {
      const updated = await unwrap(window.api.pd.update(current.id, input))
      message.success('已更新')
      setCurrent(updated)
      setMode('view')
    } else {
      await unwrap(window.api.pd.create(input))
      message.success('已创建')
      onClose()
    }
    await load()
  }

  // 删除
  const onRemove = async (): Promise<void> => {
    if (!current) return
    await unwrap(window.api.pd.remove(current.id))
    message.success('已删除')
    onClose()
    await load()
  }

  // 按图片比例撑开卡片
  const onImageLoad = (e: SyntheticEvent<HTMLImageElement>): void => {
    const el = e.currentTarget
    const box = el.parentElement
    if (!box || !el.naturalWidth || !el.naturalHeight) return
    box.style.aspectRatio = `${el.naturalWidth} / ${el.naturalHeight}`
  }

  // 渲染图片字段
  const renderPathField = (field: ImageField, label: string): JSX.Element => (
    <>
      <Form.Item name={field} hidden>
        <Input />
      </Form.Item>
      <Form.Item label={label}>
        <div className="media-row">
          <Button onClick={() => void pickImage(field)}>选择并入库</Button>
          <Form.Item noStyle shouldUpdate>
            {() => {
              const p = form.getFieldValue(field) as string | undefined
              if (!p) return <Text type="secondary">未选择</Text>
              return (
                <>
                  <img className="thumb" src={window.api.media.toMediaUrl(p)} alt="" />
                  <Text type="secondary">{ellipsis(p, 36)}</Text>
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

  const textOrDash = (v: string | null | undefined): string => v?.trim() || '-'
  const cover = current ? coverOf(current) : null
  const isFormMode = mode === 'edit' || mode === 'create'
  const drawerTitle =
    mode === 'create' ? '新建商品素材' : mode === 'edit' ? `编辑 ${current?.id}` : `查看 ${current?.id}`

  const drawerExtra = (
    <Space>
      {mode === 'view' && current && (
        <>
          <Button icon={<EditOutlined />} type="primary" onClick={onEnterEdit}>
            编辑
          </Button>
          <Popconfirm title="确认删除该商品素材？" onConfirm={() => void onRemove()}>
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

  // 查看态图片链接
  const renderImageLink = (path: string | null, label: string): JSX.Element => (
    <Descriptions.Item label={label}>
      {path ? (
        <Link onClick={() => void unwrap(window.api.media.open(path))}>打开本地文件</Link>
      ) : (
        '-'
      )}
    </Descriptions.Item>
  )

  return (
    <div>
      <div className="toolbar">
        <Title level={4} style={{ margin: 0 }}>
          商品素材
        </Title>
        <Input
          style={{ width: 260 }}
          allowClear
          placeholder="搜索名称 / 卖点 / 标签 / 编号"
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
          新建商品
        </Button>
      </div>

      <Spin spinning={loading}>
        {list.length === 0 && !loading ? (
          <Empty description="暂无商品素材" style={{ marginTop: 64 }} />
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
                        <ShoppingOutlined style={{ fontSize: 28 }} />
                        <span>暂无图片</span>
                      </div>
                    )}
                  </div>
                  <div className="vt-card-meta">
                    <div className="vt-card-id">{item.id}</div>
                    <div className="mm-card-desc">{ellipsis(item.sku_name, 36)}</div>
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
              <Descriptions.Item label="商品名称">{textOrDash(current.sku_name)}</Descriptions.Item>
              <Descriptions.Item label="卖点">
                <div style={{ whiteSpace: 'pre-wrap' }}>{textOrDash(current.sku_sellpoint)}</div>
              </Descriptions.Item>
              <Descriptions.Item label="目标用户">{textOrDash(current.sku_user)}</Descriptions.Item>
              <Descriptions.Item label="使用场景">{textOrDash(current.sku_space)}</Descriptions.Item>
              <Descriptions.Item label="材质">{textOrDash(current.sku_material)}</Descriptions.Item>
              <Descriptions.Item label="附加说明">
                <div style={{ whiteSpace: 'pre-wrap' }}>{textOrDash(current.comment)}</div>
              </Descriptions.Item>
              <Descriptions.Item label="标签">
                {current.tag_names?.length
                  ? current.tag_names.map((n) => <Tag key={n}>{n}</Tag>)
                  : '-'}
              </Descriptions.Item>
              {IMAGE_FIELDS.map(({ field, label }) => renderImageLink(current[field], label))}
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
              name="sku_name"
              label="商品名称"
              rules={[{ required: true, message: '商品名称必填' }]}
            >
              <Input placeholder="必填" />
            </Form.Item>
            <Form.Item name="sku_sellpoint" label="商品卖点">
              <TextArea rows={2} />
            </Form.Item>
            <Form.Item name="sku_user" label="目标用户">
              <Input />
            </Form.Item>
            <Form.Item name="sku_space" label="使用场景">
              <Input />
            </Form.Item>
            <Form.Item name="sku_material" label="商品材质">
              <Input />
            </Form.Item>
            <Form.Item name="comment" label="附加来源说明">
              <TextArea rows={2} placeholder="网站、商品编号等" />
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
            {IMAGE_FIELDS.map(({ field, label }) => renderPathField(field, label))}
          </Form>
        )}
      </Drawer>
    </div>
  )
}
