import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Button,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Typography,
  message
} from 'antd'
import { PlusOutlined, SearchOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import type { Tag } from '../../../shared/types'
import { filterSelectOption, formatTime, unwrap } from '../utils'

const { Title } = Typography

// 标签管理页（扁平列表，按创建时间倒序）
export default function TagPage(): JSX.Element {
  const [flat, setFlat] = useState<Tag[]>([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Tag | null>(null)
  const [form] = Form.useForm()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setFlat(await unwrap(window.api.tag.list()))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const rows = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return flat
    return flat.filter(
      (r) => r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q)
    )
  }, [flat, keyword])

  // 打开新建弹窗
  const onCreate = (parentId?: string | null): void => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ parent_id: parentId || undefined })
    setOpen(true)
  }

  // 打开编辑弹窗
  const onEdit = (record: Tag): void => {
    setEditing(record)
    form.setFieldsValue({ name: record.name, parent_id: record.parent_id || undefined })
    setOpen(true)
  }

  // 提交表单
  const onSubmit = async (): Promise<void> => {
    const values = await form.validateFields()
    const input = {
      name: values.name,
      parent_id: values.parent_id || null
    }
    if (editing) {
      await unwrap(window.api.tag.update(editing.id, input))
      message.success('已更新')
    } else {
      await unwrap(window.api.tag.create(input))
      message.success('已创建')
    }
    setOpen(false)
    await load()
  }

  // 删除标签
  const onRemove = async (id: string): Promise<void> => {
    await unwrap(window.api.tag.remove(id))
    message.success('已删除')
    await load()
  }

  const parentOptions = flat
    .filter((t) => !editing || t.id !== editing.id)
    .map((t) => ({ value: t.id, label: `${t.name}（${t.id}）` }))

  const columns: ColumnsType<Tag> = [
    {
      title: '编号',
      dataIndex: 'id',
      width: 120
    },
    {
      title: '标签名字',
      dataIndex: 'name'
    },
    {
      title: '上级编号',
      dataIndex: 'parent_id',
      width: 120,
      render: (v) => v || '-'
    },
    {
      title: '创建时间',
      dataIndex: 'create_time',
      width: 180,
      render: formatTime
    },
    {
      title: '操作',
      width: 220,
      render: (_, record) => (
        <Space>
          <Button type="link" size="small" onClick={() => onEdit(record)}>
            编辑
          </Button>
          <Button type="link" size="small" onClick={() => onCreate(record.id)}>
            添加子标签
          </Button>
          <Popconfirm title="确认删除该标签？" onConfirm={() => void onRemove(record.id)}>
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
          标签管理
        </Title>
        <Input
          style={{ width: 260 }}
          allowClear
          placeholder="搜索标签名字 / 编号"
          prefix={<SearchOutlined />}
          value={keyword}
          onChange={(e) => {
            setKeyword(e.target.value)
            setPage(1)
          }}
        />
        <div style={{ flex: 1 }} />
        <Button type="primary" icon={<PlusOutlined />} onClick={() => onCreate()}>
          新建标签
        </Button>
      </div>
      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={rows}
        size="middle"
        scroll={{ x: 900, y: 'calc(100vh - 220px)' }}
        pagination={{
          current: page,
          pageSize,
          total: rows.length,
          showSizeChanger: true,
          pageSizeOptions: [20, 50, 100, 200],
          showTotal: (total) => `共 ${total} 个标签`,
          onChange: (p, size) => {
            setPage(p)
            setPageSize(size)
          }
        }}
        locale={{ emptyText: keyword.trim() ? '没有匹配的标签' : '暂无标签，请先新建' }}
      />
      <Modal
        title={editing ? '编辑标签' : '新建标签'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => void onSubmit()}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="name" label="标签名字" rules={[{ required: true, message: '请输入标签名字' }]}>
            <Input placeholder="例如：时尚、户外" maxLength={50} />
          </Form.Item>
          <Form.Item name="parent_id" label="上级标签">
            <Select
              allowClear
              showSearch
              placeholder="输入标签名搜索"
              options={parentOptions}
              filterOption={filterSelectOption}
              optionFilterProp="label"
              listHeight={360}
              virtual
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
