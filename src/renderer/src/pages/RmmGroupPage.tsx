import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Button,
  Descriptions,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Space,
  Table,
  Tag,
  Typography,
  message
} from 'antd'
import { CloudSyncOutlined, EyeOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import type { RmmGroup, RmmGroupDetail } from '../../../shared/types'
import { formatTime, unwrap } from '../utils'

const { Title, Text, Paragraph } = Typography
const { TextArea } = Input

// 渲染分组同步状态标签
function syncStatusTag(status: string): JSX.Element {
  const map: Record<string, { color: string; label: string }> = {
    pending: { color: 'default', label: '待同步' },
    syncing: { color: 'processing', label: '同步中' },
    synced: { color: 'success', label: '已同步' },
    failed: { color: 'error', label: '失败' },
    deleted: { color: 'default', label: '已删除' }
  }
  const item = map[status] || { color: 'default', label: status }
  return <Tag color={item.color}>{item.label}</Tag>
}

// 远程组状态文案
function remoteStatusText(status: number | null | undefined): string {
  if (status === 1) return '可用'
  if (status === 0) return '处理中'
  if (status === 2) return '失败'
  if (status == null) return '-'
  return String(status)
}

// 远程素材分组管理页
export default function RmmGroupPage(): JSX.Element {
  const [list, setList] = useState<RmmGroup[]>([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<RmmGroup | null>(null)
  const [syncingId, setSyncingId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detail, setDetail] = useState<RmmGroupDetail | null>(null)
  const [form] = Form.useForm()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setList(await unwrap(window.api.rmmGroup.list(keyword.trim() || undefined)))
    } finally {
      setLoading(false)
    }
  }, [keyword])

  useEffect(() => {
    void load()
  }, [load])

  const rows = useMemo(() => list, [list])

  // 打开新建弹窗
  const onCreate = (): void => {
    setEditing(null)
    form.resetFields()
    setOpen(true)
  }

  // 打开编辑弹窗
  const onEdit = (record: RmmGroup): void => {
    setEditing(record)
    form.setFieldsValue({ name: record.name, description: record.description || '' })
    setOpen(true)
  }

  // 打开详情抽屉
  const onOpenDetail = async (record: RmmGroup): Promise<void> => {
    setDetailOpen(true)
    setDetailLoading(true)
    setDetail(null)
    try {
      setDetail(await unwrap(window.api.rmmGroup.detail(record.id)))
    } catch (e: unknown) {
      message.error(e instanceof Error ? e.message : String(e))
      setDetailOpen(false)
    } finally {
      setDetailLoading(false)
    }
  }

  // 关闭详情
  const onCloseDetail = (): void => {
    setDetailOpen(false)
    setDetail(null)
  }

  // 提交表单
  const onSubmit = async (): Promise<void> => {
    const values = await form.validateFields()
    const input = {
      name: values.name,
      description: values.description || null
    }
    if (editing) {
      await unwrap(window.api.rmmGroup.update(editing.id, input))
      message.success('已更新')
    } else {
      await unwrap(window.api.rmmGroup.create(input))
      message.success('已创建')
    }
    setOpen(false)
    await load()
  }

  // 删除分组
  const onRemove = async (id: string): Promise<void> => {
    await unwrap(window.api.rmmGroup.remove(id))
    message.success('已删除')
    await load()
  }

  // 同步分组到远程
  const onSync = async (id: string): Promise<void> => {
    setSyncingId(id)
    try {
      await unwrap(window.api.rmmGroup.sync(id))
      message.success('分组已同步远程')
      await load()
      if (detailOpen && detail?.local.id === id) {
        setDetail(await unwrap(window.api.rmmGroup.detail(id)))
      }
    } finally {
      setSyncingId(null)
    }
  }

  const columns: ColumnsType<RmmGroup> = [
    { title: '编号', dataIndex: 'id', width: 120 },
    { title: '分组名称', dataIndex: 'name', width: 180 },
    {
      title: '描述',
      dataIndex: 'description',
      ellipsis: true,
      render: (v) => v || '-'
    },
    {
      title: '同步状态',
      dataIndex: 'sync_status',
      width: 100,
      render: (v) => syncStatusTag(v)
    },
    {
      title: '远程组 ID',
      dataIndex: 'remote_group_id',
      width: 160,
      ellipsis: true,
      render: (v) => v || '-'
    },
    {
      title: '素材数',
      dataIndex: 'material_count',
      width: 80,
      align: 'center'
    },
    {
      title: '创建时间',
      dataIndex: 'create_time',
      width: 170,
      render: formatTime
    },
    {
      title: '操作',
      key: 'actions',
      width: 260,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4}>
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => void onOpenDetail(record)}
          >
            详情
          </Button>
          <Button type="link" size="small" onClick={() => onEdit(record)}>
            编辑
          </Button>
          <Button
            type="link"
            size="small"
            icon={<CloudSyncOutlined />}
            loading={syncingId === record.id}
            onClick={() => void onSync(record.id)}
          >
            同步
          </Button>
          <Popconfirm title="确认删除该分组？" onConfirm={() => void onRemove(record.id)}>
            <Button type="link" size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ]

  const local = detail?.local
  const remote = detail?.remote

  return (
    <div>
      <div className="toolbar">
        <Title level={4} style={{ margin: 0 }}>
          远程素材分组
        </Title>
        <Input
          style={{ width: 260 }}
          allowClear
          placeholder="搜索名称 / 描述 / 编号"
          prefix={<SearchOutlined />}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onPressEnter={() => void load()}
        />
        <Button onClick={() => void load()}>查询</Button>
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={onCreate}>
          新建分组
        </Button>
      </div>

      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={rows}
        scroll={{ x: 1100, y: 'calc(100vh - 220px)' }}
        pagination={{
          current: page,
          pageSize,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条`,
          onChange: (p, ps) => {
            setPage(p)
            setPageSize(ps)
          }
        }}
      />

      <Modal
        title={editing ? `编辑 ${editing.id}` : '新建远程素材分组'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => void onSubmit()}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label="分组名称"
            rules={[
              { required: true, message: '分组名称必填' },
              { max: 64, message: '不超过 64 字符' }
            ]}
          >
            <Input placeholder="同步到远程的组名" />
          </Form.Item>
          <Form.Item name="description" label="分组描述" rules={[{ max: 300, message: '不超过 300 字符' }]}>
            <TextArea rows={3} placeholder="可选" />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        title={local ? `分组详情 ${local.id}` : '分组详情'}
        width={560}
        open={detailOpen}
        onClose={onCloseDetail}
        destroyOnClose
        loading={detailLoading}
        extra={
          local && (
            <Button
              icon={<CloudSyncOutlined />}
              loading={syncingId === local.id}
              onClick={() => void onSync(local.id)}
            >
              同步远程
            </Button>
          )
        }
      >
        {local && (
          <>
            <Title level={5} style={{ marginTop: 0 }}>
              本地信息
            </Title>
            <Descriptions column={1} size="small" labelStyle={{ width: 140, color: '#666' }}>
              <Descriptions.Item label="编号">{local.id}</Descriptions.Item>
              <Descriptions.Item label="分组名称">{local.name}</Descriptions.Item>
              <Descriptions.Item label="描述">{local.description || '-'}</Descriptions.Item>
              <Descriptions.Item label="类型">{local.group_type || 'AIGC'}</Descriptions.Item>
              <Descriptions.Item label="同步状态">
                {syncStatusTag(local.sync_status)}
                {local.sync_error && (
                  <Paragraph type="danger" style={{ marginBottom: 0, marginTop: 4 }}>
                    {local.sync_error}
                  </Paragraph>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="组内素材数">{local.material_count}</Descriptions.Item>
              <Descriptions.Item label="远程本地 ID">
                {local.remote_group_local_id ?? '-'}
              </Descriptions.Item>
              <Descriptions.Item label="远程组 ID">
                {local.remote_group_id ? <Text copyable>{local.remote_group_id}</Text> : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="最近同步">
                {local.last_sync_time ? formatTime(local.last_sync_time) : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="创建时间">{formatTime(local.create_time)}</Descriptions.Item>
              <Descriptions.Item label="修改时间">{formatTime(local.modify_time)}</Descriptions.Item>
            </Descriptions>

            <Title level={5} style={{ marginTop: 24 }}>
              远程素材组
            </Title>
            {!local.remote_group_local_id ? (
              <Paragraph type="secondary">尚未同步到远程，暂无远程组信息。</Paragraph>
            ) : detail?.remote_error ? (
              <Paragraph type="danger">{detail.remote_error}</Paragraph>
            ) : remote ? (
              <Descriptions column={1} size="small" labelStyle={{ width: 140, color: '#666' }}>
                <Descriptions.Item label="远程本地 ID">{remote.id}</Descriptions.Item>
                <Descriptions.Item label="字节组 ID">
                  {remote.groupId ? <Text copyable>{remote.groupId}</Text> : '-'}
                </Descriptions.Item>
                <Descriptions.Item label="组名">{remote.groupName || '-'}</Descriptions.Item>
                <Descriptions.Item label="描述">{remote.groupDesc || '-'}</Descriptions.Item>
                <Descriptions.Item label="类型">{remote.groupType || '-'}</Descriptions.Item>
                <Descriptions.Item label="供应商">{remote.provider || '-'}</Descriptions.Item>
                <Descriptions.Item label="状态">
                  {remoteStatusText(remote.status)}
                </Descriptions.Item>
                <Descriptions.Item label="pin">{remote.pin || '-'}</Descriptions.Item>
                <Descriptions.Item label="appId">{remote.appId || '-'}</Descriptions.Item>
                <Descriptions.Item label="远程创建时间">
                  {remote.createTime || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="远程更新时间">
                  {remote.updateTime || '-'}
                </Descriptions.Item>
              </Descriptions>
            ) : (
              <Paragraph type="secondary">暂无远程数据</Paragraph>
            )}
          </>
        )}
      </Drawer>
    </div>
  )
}
