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
  CloudSyncOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  UserOutlined
} from '@ant-design/icons'
import type { RmmGroup, RmmMaterial, Tag as TagEntity } from '../../../shared/types'
import { ellipsis, filterSelectOption, formatTime, unwrap } from '../utils'
import MasonryLayout from '../components/MasonryLayout'

const { Title, Text, Paragraph, Link } = Typography
const { TextArea } = Input

const IMAGE_FILTERS = [
  { name: '图片', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'] }
]

const SYNC_OPTIONS = [
  { value: 'none', label: '未同步' },
  { value: 'pending', label: '待同步' },
  { value: 'syncing', label: '同步中' },
  { value: 'synced', label: '已同步' },
  { value: 'failed', label: '失败' }
]

type PanelMode = 'view' | 'edit' | 'create'

// 渲染素材同步状态标签
function syncStatusTag(status: string): JSX.Element {
  const map: Record<string, { color: string; label: string }> = {
    none: { color: 'default', label: '未同步' },
    pending: { color: 'warning', label: '待同步' },
    syncing: { color: 'processing', label: '同步中' },
    synced: { color: 'success', label: '已同步' },
    failed: { color: 'error', label: '失败' }
  }
  const item = map[status] || { color: 'default', label: status }
  return <Tag color={item.color}>{item.label}</Tag>
}

// 封面图：半身照 > 多视图
function coverOf(r: RmmMaterial): string | null {
  return r.half_shot_path || r.multi_views_shot || null
}

// 远程模特素材管理页
export default function RmmPage(): JSX.Element {
  const [list, setList] = useState<RmmMaterial[]>([])
  const [groups, setGroups] = useState<RmmGroup[]>([])
  const [tags, setTags] = useState<TagEntity[]>([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [tagIds, setTagIds] = useState<string[]>([])
  const [groupId, setGroupId] = useState<string | undefined>()
  const [syncStatus, setSyncStatus] = useState<string | undefined>()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<PanelMode>('view')
  const [current, setCurrent] = useState<RmmMaterial | null>(null)
  const [busy, setBusy] = useState(false)
  const [form] = Form.useForm()

  const loadGroups = useCallback(async () => {
    setGroups(await unwrap(window.api.rmmGroup.list()))
  }, [])

  const loadTags = useCallback(async () => {
    setTags(await unwrap(window.api.tag.list()))
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setList(
        await unwrap(
          window.api.rmmMaterial.list({
            keyword: keyword.trim() || undefined,
            tagIds,
            groupId,
            syncStatus
          })
        )
      )
    } finally {
      setLoading(false)
    }
  }, [keyword, tagIds, groupId, syncStatus])

  useEffect(() => {
    void loadGroups()
    void loadTags()
  }, [loadGroups, loadTags])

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
    if (groups.length === 0) {
      message.warning('请先创建远程素材分组')
      return
    }
    setCurrent(null)
    setMode('create')
    form.resetFields()
    setOpen(true)
  }

  // 打开查看
  const onOpenView = (record: RmmMaterial): void => {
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

  const mediaSubDir = current && mode !== 'create' ? `rmm/${current.id}` : 'rmm/tmp'

  // 选择单张图片
  const pickImage = async (field: 'half_shot_path' | 'multi_views_shot'): Promise<void> => {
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
      group_id: values.group_id,
      model_desc: values.model_desc,
      model_prompt: values.model_prompt || null,
      model_comment: values.model_comment || null,
      half_shot_path: values.half_shot_path || null,
      multi_views_shot: values.multi_views_shot || null,
      public_url: values.public_url?.trim() || null,
      tag_ids: values.tag_ids || []
    }
    if (mode === 'edit' && current) {
      const updated = await unwrap(window.api.rmmMaterial.update(current.id, input))
      message.success('已更新')
      setCurrent(updated)
      setMode('view')
    } else {
      await unwrap(window.api.rmmMaterial.create(input))
      message.success('已创建')
      onClose()
    }
    await load()
  }

  // 删除
  const onRemove = async (): Promise<void> => {
    if (!current) return
    setBusy(true)
    try {
      await unwrap(window.api.rmmMaterial.remove(current.id))
      message.success('已删除')
      onClose()
      await load()
    } finally {
      setBusy(false)
    }
  }

  // 同步到远程
  const onSync = async (): Promise<void> => {
    if (!current) return
    setBusy(true)
    try {
      const updated = await unwrap(window.api.rmmMaterial.sync(current.id))
      message.success('已同步远程')
      setCurrent(updated)
      await load()
    } finally {
      setBusy(false)
    }
  }

  // 刷新远程状态
  const onRefreshStatus = async (): Promise<void> => {
    if (!current) return
    setBusy(true)
    try {
      const updated = await unwrap(window.api.rmmMaterial.refreshStatus(current.id))
      message.success('状态已刷新')
      setCurrent(updated)
      await load()
    } finally {
      setBusy(false)
    }
  }

  const onImageLoad = (e: SyntheticEvent<HTMLImageElement>): void => {
    const el = e.currentTarget
    const box = el.parentElement
    if (!box || !el.naturalWidth || !el.naturalHeight) return
    box.style.aspectRatio = `${el.naturalWidth} / ${el.naturalHeight}`
  }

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
    mode === 'create'
      ? '新建远程模特素材'
      : mode === 'edit'
        ? `编辑 ${current?.id}`
        : `查看 ${current?.id}`

  const drawerExtra = (
    <Space>
      {mode === 'view' && current && (
        <>
          <Button
            icon={<CloudSyncOutlined />}
            loading={busy}
            onClick={() => void onSync()}
            disabled={!current.public_url?.trim()}
          >
            同步远程
          </Button>
          {current.remote_asset_local_id && (
            <Button icon={<ReloadOutlined />} loading={busy} onClick={() => void onRefreshStatus()}>
              刷新状态
            </Button>
          )}
          <Button icon={<EditOutlined />} type="primary" onClick={onEnterEdit}>
            编辑
          </Button>
          <Popconfirm title="确认删除该素材？" onConfirm={() => void onRemove()}>
            <Button danger icon={<DeleteOutlined />} loading={busy}>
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

  const renderImageLink = (path: string | null, label: string): JSX.Element => (
    <Descriptions.Item label={label}>
      {path ? (
        <Link onClick={() => void unwrap(window.api.media.open(path))}>打开本地文件</Link>
      ) : (
        '-'
      )}
    </Descriptions.Item>
  )

  const groupOptions = groups.map((g) => ({
    value: g.id,
    label: `${g.name}（${g.id}）${g.sync_status === 'synced' ? '' : ' · 未同步远程'}`
  }))

  return (
    <div>
      <div className="toolbar">
        <Title level={4} style={{ margin: 0 }}>
          远程模特素材
        </Title>
        <Input
          style={{ width: 220 }}
          allowClear
          placeholder="搜索描写 / 标签 / 编号"
          prefix={<SearchOutlined />}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onPressEnter={() => void load()}
        />
        <Select
          allowClear
          placeholder="所属分组"
          style={{ width: 180 }}
          value={groupId}
          onChange={setGroupId}
          options={groupOptions}
          showSearch
          filterOption={filterSelectOption}
          optionFilterProp="label"
        />
        <Select
          allowClear
          placeholder="同步状态"
          style={{ width: 120 }}
          value={syncStatus}
          onChange={setSyncStatus}
          options={SYNC_OPTIONS}
        />
        <Select
          mode="multiple"
          allowClear
          showSearch
          placeholder="按标签筛选"
          style={{ minWidth: 160 }}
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
          新建素材
        </Button>
      </div>

      <Spin spinning={loading}>
        {list.length === 0 && !loading ? (
          <Empty description="暂无远程模特素材" style={{ marginTop: 64 }} />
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
                    <div className="vt-card-id">
                      {item.id} {syncStatusTag(item.sync_status)}
                    </div>
                    <div className="mm-card-desc">{ellipsis(item.model_desc, 36)}</div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {item.group_name}
                    </Text>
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
              <Descriptions.Item label="所属分组">
                {current.group_name}（{current.group_id}）
              </Descriptions.Item>
              <Descriptions.Item label="同步状态">
                {syncStatusTag(current.sync_status)}
                {current.sync_error && (
                  <Paragraph type="danger" style={{ marginBottom: 0, marginTop: 4 }}>
                    {current.sync_error}
                  </Paragraph>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="远程引用">
                {current.asset_ref ? <Text copyable>{current.asset_ref}</Text> : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="远程素材 ID">
                {current.remote_asset_id || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="远程状态">
                {current.vendor_status || '-'}
              </Descriptions.Item>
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
              {renderImageLink(current.half_shot_path, '半身照（本地）')}
              {renderImageLink(current.multi_views_shot, '多视图（本地）')}
              <Descriptions.Item label="同步公网 URL">
                {current.public_url ? <Text copyable>{current.public_url}</Text> : '-'}
              </Descriptions.Item>
              {current.vendor_url && (
                <Descriptions.Item label="远程预览">
                  <Link href={current.vendor_url} target="_blank">
                    打开 vendorUrl
                  </Link>
                </Descriptions.Item>
              )}
              <Descriptions.Item label="最近同步">
                {current.last_sync_time ? formatTime(current.last_sync_time) : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="创建时间">{formatTime(current.create_time)}</Descriptions.Item>
              <Descriptions.Item label="修改时间">{formatTime(current.modify_time)}</Descriptions.Item>
            </Descriptions>
          </>
        )}

        {isFormMode && (
          <Form form={form} layout="vertical">
            <Form.Item
              name="group_id"
              label="所属分组"
              rules={[{ required: true, message: '请选择所属分组' }]}
            >
              <Select
                showSearch
                placeholder="必选，须先创建分组"
                options={groupOptions}
                filterOption={filterSelectOption}
                optionFilterProp="label"
              />
            </Form.Item>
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
            <Form.Item
              name="public_url"
              label="同步公网 URL"
              rules={[
                { required: true, message: '请填写远程可访问的图片 URL' },
                { type: 'url', message: '必须是有效的 HTTP/HTTPS 地址' }
              ]}
              extra="远程同步时使用此地址；无需配置全局公网 URL 前缀"
            >
              <Input placeholder="https://your-cdn.example.com/path/to/image.jpg" />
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
            {renderPathField('half_shot_path', '半身照（仅本地展示）', () =>
              void pickImage('half_shot_path')
            )}
            {renderPathField('multi_views_shot', '多视图（仅本地备份，可选）', () =>
              void pickImage('multi_views_shot')
            )}
          </Form>
        )}
      </Drawer>
    </div>
  )
}
