import { useCallback, useEffect, useState } from 'react'
import { Button, Checkbox, Divider, Input, Space, Typography, message } from 'antd'
import { FolderOpenOutlined } from '@ant-design/icons'
import { unwrap } from '../utils'

const { Title, Paragraph, Text } = Typography

// 数据目录与 RMM 远程配置页
export default function SettingsPage(): JSX.Element {
  const [paths, setPaths] = useState<{
    dataRoot: string
    dbPath: string
    mediaRoot: string
    configPath: string
    defaultDataRoot: string
    apiBaseUrl: string | null
  } | null>(null)
  const [rmmConfig, setRmmConfig] = useState({
    rmm_api_base_url: '',
    rmm_api_key: '',
    rmm_public_url_base: ''
  })
  const [migrate, setMigrate] = useState(true)
  const [busy, setBusy] = useState(false)
  const [rmmBusy, setRmmBusy] = useState(false)

  const load = useCallback(async () => {
    setPaths(await unwrap(window.api.getPaths()))
    setRmmConfig(await unwrap(window.api.rmm.getConfig()))
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // 选择并切换数据目录（热切换，不重启）
  const onChangeRoot = async (): Promise<void> => {
    const picked = await unwrap(window.api.pickDataRoot())
    if (!picked) return
    setBusy(true)
    try {
      await unwrap(window.api.setDataRoot({ path: picked, migrate }))
      message.success('数据目录已切换')
      await load()
    } finally {
      setBusy(false)
    }
  }

  // 恢复默认目录
  const onReset = async (): Promise<void> => {
    setBusy(true)
    try {
      await unwrap(window.api.resetDataRoot())
      message.success('已恢复默认数据目录')
      await load()
    } finally {
      setBusy(false)
    }
  }

  // 保存 RMM 远程配置
  const onSaveRmmConfig = async (): Promise<void> => {
    setRmmBusy(true)
    try {
      setRmmConfig(await unwrap(window.api.rmm.setConfig(rmmConfig)))
      message.success('RMM 配置已保存')
    } finally {
      setRmmBusy(false)
    }
  }

  return (
    <div>
      <Title level={4} style={{ marginTop: 0 }}>
        数据目录设置
      </Title>
      <Paragraph type="secondary">
        数据库与媒体默认存放在 D:\Document\Documents\material-manage。可改为其他目录；C
        盘仅保留很小的配置文件，用于记住自定义路径。
      </Paragraph>
      {paths && (
        <Space direction="vertical" size={8} style={{ width: '100%', marginBottom: 20 }}>
          <div>
            <Text strong>当前数据根目录：</Text>
            <br />
            <Text copyable>{paths.dataRoot}</Text>
          </div>
          <div>
            <Text type="secondary">数据库：</Text> <Text copyable>{paths.dbPath}</Text>
          </div>
          <div>
            <Text type="secondary">媒体目录：</Text> <Text copyable>{paths.mediaRoot}</Text>
          </div>
          <div>
            <Text type="secondary">配置文件：</Text> <Text copyable>{paths.configPath}</Text>
          </div>
          <div>
            <Text type="secondary">系统默认目录：</Text> {paths.defaultDataRoot}
          </div>
          <div>
            <Text strong>本地 API：</Text>
            <br />
            <Text copyable>{paths.apiBaseUrl || '未启动'}</Text>
            <Paragraph type="secondary" style={{ marginTop: 8, marginBottom: 0 }}>
              查询视频模板：
              <Text code>{paths.apiBaseUrl}/api/vt/VT00001</Text>
              <br />
              查询模特素材：
              <Text code>{paths.apiBaseUrl}/api/mm/MM00001</Text>
              <br />
              查询远程模特：
              <Text code>{paths.apiBaseUrl}/api/rmm/RMM00001</Text>
              <br />
              查询远程分组：
              <Text code>{paths.apiBaseUrl}/api/rmm-group/RMMG00001</Text>
              <br />
              查询风格：
              <Text code>{paths.apiBaseUrl}/api/ss/SS00001</Text>
              <br />
              查询勾子：
              <Text code>{paths.apiBaseUrl}/api/hk/HK00001</Text>
            </Paragraph>
          </div>
        </Space>
      )}
      <Checkbox checked={migrate} onChange={(e) => setMigrate(e.target.checked)}>
        切换时迁移现有 data / media（若目标处尚无）
      </Checkbox>
      <div style={{ marginTop: 16 }}>
        <Space>
          <Button
            type="primary"
            icon={<FolderOpenOutlined />}
            loading={busy}
            onClick={() => void onChangeRoot()}
          >
            选择新目录
          </Button>
          <Button loading={busy} onClick={() => void onReset()}>
            恢复默认
          </Button>
        </Space>
      </div>

      <Divider />

      <Title level={4}>RMM 远程同步配置</Title>
      <Paragraph type="secondary">
        同步多视图到字节素材库需配置 API Key。每条素材可单独填写 <Text strong>public_url</Text> 作为同步地址；
        也可选填下方「公网 URL 前缀」，自动拼接本地多视图相对路径。
      </Paragraph>
      <Space direction="vertical" size={12} style={{ width: '100%', maxWidth: 640, marginBottom: 16 }}>
        <div>
          <Text strong>API Base URL</Text>
          <Input
            value={rmmConfig.rmm_api_base_url}
            placeholder="https://model.jdcloud.com/joycreator/openApi"
            onChange={(e) => setRmmConfig({ ...rmmConfig, rmm_api_base_url: e.target.value })}
          />
        </div>
        <div>
          <Text strong>API Key</Text>
          <Input.Password
            value={rmmConfig.rmm_api_key}
            placeholder="pk-xxxxxxxx 或 Bearer pk-xxxxxxxx"
            onChange={(e) => setRmmConfig({ ...rmmConfig, rmm_api_key: e.target.value })}
          />
        </div>
        <div>
          <Text strong>公网 URL 前缀（可选）</Text>
          <Input
            value={rmmConfig.rmm_public_url_base}
            placeholder="不填则需在每条素材上手写 public_url"
            onChange={(e) => setRmmConfig({ ...rmmConfig, rmm_public_url_base: e.target.value })}
          />
        </div>
        <Button type="primary" loading={rmmBusy} onClick={() => void onSaveRmmConfig()}>
          保存 RMM 配置
        </Button>
      </Space>

      <Paragraph type="secondary" style={{ marginTop: 24 }}>
        也可启动前设置环境变量 <Text code>MATERIAL_DATA_DIR</Text>（优先级最高）、
        <Text code>MATERIAL_API_PORT</Text>（默认 18765）。
      </Paragraph>
    </div>
  )
}
