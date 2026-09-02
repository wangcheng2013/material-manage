import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

const COLUMN_WIDTH = 220
const GAP = 16
const DEFAULT_ITEM_HEIGHT = 320

type MasonryLayoutProps<T> = {
  items: T[]
  getKey: (item: T) => string
  renderItem: (item: T) => ReactNode
}

// 按最短列补位的瀑布流布局
export default function MasonryLayout<T>({
  items,
  getKey,
  renderItem
}: MasonryLayoutProps<T>): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const heightMap = useRef(new Map<string, number>())
  const [colCount, setColCount] = useState(1)
  const [version, setVersion] = useState(0)

  // 根据容器宽度计算列数
  const updateColCount = useCallback(() => {
    const w = containerRef.current?.clientWidth ?? 0
    const next = Math.max(1, Math.floor((w + GAP) / (COLUMN_WIDTH + GAP)))
    setColCount((prev) => (prev === next ? prev : next))
  }, [])

  useEffect(() => {
    updateColCount()
    const ro = new ResizeObserver(updateColCount)
    if (containerRef.current) ro.observe(containerRef.current)
    return () => ro.disconnect()
  }, [updateColCount])

  // 最短列分配：保持数据顺序，依次放入当前最矮列
  const columns = useMemo(() => {
    const buckets: T[][] = Array.from({ length: colCount }, () => [])
    const colHeights = new Array(colCount).fill(0)
    for (const item of items) {
      let minIdx = 0
      for (let i = 1; i < colCount; i++) {
        if (colHeights[i] < colHeights[minIdx]) minIdx = i
      }
      buckets[minIdx].push(item)
      const h = heightMap.current.get(getKey(item)) ?? DEFAULT_ITEM_HEIGHT
      colHeights[minIdx] += h + GAP
    }
    return buckets
    // version 触发高度更新后重新分配
  }, [items, colCount, getKey, version])

  // 卡片高度变化时重新补位
  const onItemResize = useCallback((key: string, height: number) => {
    const rounded = Math.round(height)
    if (heightMap.current.get(key) === rounded) return
    heightMap.current.set(key, rounded)
    setVersion((v) => v + 1)
  }, [])

  // 列表变化时清理已删除项的高度缓存
  useEffect(() => {
    const keys = new Set(items.map(getKey))
    for (const key of heightMap.current.keys()) {
      if (!keys.has(key)) heightMap.current.delete(key)
    }
    setVersion((v) => v + 1)
  }, [items, getKey])

  return (
    <div ref={containerRef} className="vt-waterfall">
      {columns.map((col, colIdx) => (
        <div key={colIdx} className="vt-waterfall-col">
          {col.map((item) => {
            const key = getKey(item)
            return (
              <MasonryItem key={key} itemKey={key} onResize={onItemResize}>
                {renderItem(item)}
              </MasonryItem>
            )
          })}
        </div>
      ))}
    </div>
  )
}

type MasonryItemProps = {
  itemKey: string
  onResize: (key: string, height: number) => void
  children: ReactNode
}

// 监听单个卡片高度
function MasonryItem({ itemKey, onResize, children }: MasonryItemProps): JSX.Element {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const report = (): void => onResize(itemKey, el.getBoundingClientRect().height)
    report()
    const ro = new ResizeObserver(report)
    ro.observe(el)
    return () => ro.disconnect()
  }, [itemKey, onResize])

  return <div ref={ref}>{children}</div>
}
