import { Layout, Menu } from 'antd'
import {
  BarChartOutlined,
  CloudOutlined,
  FolderOpenOutlined,
  HighlightOutlined,
  SettingOutlined,
  ShoppingOutlined,
  TagsOutlined,
  ThunderboltOutlined,
  UserOutlined,
  VideoCameraOutlined
} from '@ant-design/icons'
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import TagPage from './pages/TagPage'
import TagStatsPage from './pages/TagStatsPage'
import VtPage from './pages/VtPage'
import MmPage from './pages/MmPage'
import PdPage from './pages/PdPage'
import RmmGroupPage from './pages/RmmGroupPage'
import RmmPage from './pages/RmmPage'
import PromptLibPage from './pages/PromptLibPage'
import SettingsPage from './pages/SettingsPage'

const { Sider, Content } = Layout

// 带侧栏导航的应用壳
function AppShell(): JSX.Element {
  const navigate = useNavigate()
  const location = useLocation()
  const selected = location.pathname.startsWith('/rmm-group')
    ? '/rmm-group'
    : location.pathname.startsWith('/rmm')
      ? '/rmm'
      : location.pathname.startsWith('/ss')
        ? '/ss'
        : location.pathname.startsWith('/hk')
          ? '/hk'
          : location.pathname.startsWith('/mm')
            ? '/mm'
            : location.pathname.startsWith('/pd')
              ? '/pd'
              : location.pathname.startsWith('/tag-stats')
                ? '/tag-stats'
                : location.pathname.startsWith('/tags')
                  ? '/tags'
                  : location.pathname.startsWith('/settings')
                    ? '/settings'
                    : '/vt'

  return (
    <Layout className="app-layout">
      <Sider width={220} className="app-sider" collapsible={false}>
        <div className="app-logo">素材管理系统</div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selected]}
          style={{ background: 'transparent', borderInlineEnd: 'none', flex: 1 }}
          onClick={({ key }) => navigate(key)}
          items={[
            { key: '/vt', icon: <VideoCameraOutlined />, label: '视频模板' },
            { key: '/ss', icon: <HighlightOutlined />, label: '风格库' },
            { key: '/hk', icon: <ThunderboltOutlined />, label: '勾子库' },
            { key: '/mm', icon: <UserOutlined />, label: '模特素材' },
            { key: '/pd', icon: <ShoppingOutlined />, label: '商品素材' },
            { key: '/rmm-group', icon: <FolderOpenOutlined />, label: '远程素材分组' },
            { key: '/rmm', icon: <CloudOutlined />, label: '远程模特素材' },
            { key: '/tags', icon: <TagsOutlined />, label: '标签管理' },
            { key: '/tag-stats', icon: <BarChartOutlined />, label: '标签数据' },
            { key: '/settings', icon: <SettingOutlined />, label: '数据目录' }
          ]}
        />
      </Sider>
      <Layout className="app-main">
        <Content className="app-content">
          <Routes>
            <Route path="/" element={<Navigate to="/vt" replace />} />
            <Route path="/vt" element={<VtPage />} />
            <Route path="/ss" element={<PromptLibPage kind="ss" />} />
            <Route path="/hk" element={<PromptLibPage kind="hk" />} />
            <Route path="/mm" element={<MmPage />} />
            <Route path="/pd" element={<PdPage />} />
            <Route path="/rmm-group" element={<RmmGroupPage />} />
            <Route path="/rmm" element={<RmmPage />} />
            <Route path="/tags" element={<TagPage />} />
            <Route path="/tag-stats" element={<TagStatsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  )
}

// 应用根组件
export default function App(): JSX.Element {
  return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppShell />
    </HashRouter>
  )
}
