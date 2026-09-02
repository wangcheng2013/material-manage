import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, Input, Space, Table, Typography } from 'antd'
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import type { TagVtStat } from '../../../shared/types'
import { unwrap } from '../utils'

const { Title, Text } = Typography

// 标签数据统计页：每个标签对应的视频模板数量
export default function TagStatsPage(): JSX.Element {
  const [list, setList] = useState<TagVtStat[]>([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setList(await unwrap(window.api.tag.listVtStats()))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const rows = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (r) =>
        r.tag_name.toLowerCase().includes(q) ||
        r.tag_id.toLowerCase().includes(q)
    )
  }, [list, keyword])

  const totalVt = useMemo(
    () => rows.reduce((sum, r) => sum + r.vt_count, 0),
    [rows]
  )

  const columns: ColumnsType<TagVtStat> = [
    {
      title: '标签编号',
      dataIndex: 'tag_id',
      width: 120
    },
    {
      title: '标签名字',
      dataIndex: 'tag_name'
    },
    {
      title: '上级编号',
      dataIndex: 'parent_id',
      width: 120,
      render: (v) => v || '-'
    },
    {
      title: '视频模板数量',
      dataIndex: 'vt_count',
      width: 140,
      sorter: (a, b) => a.vt_count - b.vt_count,
      defaultSortOrder: 'descend',
      render: (count: number) => <Text strong>{count}</Text>
    }
  ]

  return (
    <div>
      <div className="toolbar">
        <Title level={4} style={{ margin: 0 }}>
          标签数据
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
        <Button icon={<ReloadOutlined />} onClick={() => void load()}>
          刷新
        </Button>
        <div style={{ flex: 1 }} />
        <Space>
          <Text type="secondary">标签 {rows.length} 个</Text>
          <Text type="secondary">当前列表合计关联 {totalVt} 次</Text>
        </Space>
      </div>
      <Table
        rowKey="tag_id"
        loading={loading}
        columns={columns}
        dataSource={rows}
        pagination={{
          current: page,
          pageSize,
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 50, 100],
          showTotal: (t) => `共 ${t} 条`,
          onChange: (nextPage, nextSize) => {
            setPage(nextPage)
            setPageSize(nextSize)
          }
        }}
        locale={{ emptyText: keyword.trim() ? '没有匹配的标签' : '暂无标签数据' }}
      />
    </div>
  )
}
