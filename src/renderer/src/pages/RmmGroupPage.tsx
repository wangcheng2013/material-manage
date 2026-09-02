import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Button,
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
import { CloudSyncOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import type { RmmGroup } from '../../../shared/types'
import { formatTime, unwrap } from '../utils'

const { Title } = Typography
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
      width: 220,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4}>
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
    </div>
  )
}
