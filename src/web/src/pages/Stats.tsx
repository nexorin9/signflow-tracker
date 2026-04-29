import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiClient, type StatsSummary } from '../api/client'
import { Sidebar } from '../components/Sidebar'
import { ConnectionStatus } from '../components/ConnectionStatus'
import { useAppStore } from '../store/useAppStore'

// ============== ASCII Chart Components ==============

/**
 * ASCII Bar Chart Component
 */
interface AsciiBarChartProps {
  title: string
  data: { label: string; value: number; color?: string }[]
  unit?: string
}

function AsciiBarChart({ title, data, unit = '' }: AsciiBarChartProps) {
  if (!data || data.length === 0) {
    return (
      <div style={styles.chartCard}>
        <div style={styles.chartTitle}>{title}</div>
        <div style={styles.emptyText}>暂无数据</div>
      </div>
    )
  }

  const maxValue = Math.max(...data.map((d) => d.value), 1)
  const barWidth = 20
  const maxBars = 10
  const displayData = data.slice(0, maxBars)

  return (
    <div style={styles.chartCard}>
      <div style={styles.chartTitle}>{title}</div>
      <div style={styles.asciiChart}>
        {displayData.map((item, idx) => {
          const barCount = Math.round((item.value / maxValue) * barWidth)
          const bar = '█'.repeat(barCount)
          const label = item.label.length > 8 ? item.label.substring(0, 8) + '...' : item.label
          return (
            <div key={idx} style={styles.asciiRow}>
              <span style={styles.asciiLabel}>{label}</span>
              <span style={{ ...styles.asciiBar, color: item.color || '#4fc3f7' }}>
                {bar}
              </span>
              <span style={styles.asciiValue}>
                {item.value}
                {unit}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Status Pie Chart Component (SVG)
 */
interface PieChartData {
  label: string
  value: number
  color: string
}

interface StatusPieChartProps {
  title: string
  data: PieChartData[]
}

function StatusPieChart({ title, data }: StatusPieChartProps) {
  if (!data || data.length === 0 || data.every((d) => d.value === 0)) {
    return (
      <div style={styles.chartCard}>
        <div style={styles.chartTitle}>{title}</div>
        <div style={styles.emptyText}>暂无数据</div>
      </div>
    )
  }

  const total = data.reduce((sum, d) => sum + d.value, 0)
  const size = 140
  const center = size / 2
  const radius = size / 2 - 10
  const innerRadius = radius * 0.6

  let startAngle = 0
  const paths = data.map((item) => {
    const angle = (item.value / total) * 360
    const endAngle = startAngle + angle

    const startRad = ((startAngle - 90) * Math.PI) / 180
    const endRad = ((endAngle - 90) * Math.PI) / 180

    const x1 = center + radius * Math.cos(startRad)
    const y1 = center + radius * Math.sin(startRad)
    const x2 = center + radius * Math.cos(endRad)
    const y2 = center + radius * Math.sin(endRad)
    const ix1 = center + innerRadius * Math.cos(startRad)
    const iy1 = center + innerRadius * Math.sin(startRad)
    const ix2 = center + innerRadius * Math.cos(endRad)
    const iy2 = center + innerRadius * Math.sin(endRad)

    const largeArc = angle > 180 ? 1 : 0

    const d = [
      `M ${x1} ${y1}`,
      `A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`,
      `L ${ix2} ${iy2}`,
      `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${ix1} ${iy1}`,
      'Z',
    ].join(' ')

    const result = { d, color: item.color, label: item.label, value: item.value }
    startAngle = endAngle
    return result
  })

  return (
    <div style={styles.chartCard}>
      <div style={styles.chartTitle}>{title}</div>
      <div style={styles.pieContainer}>
        <svg width={size} height={size} style={styles.pieSvg}>
          {paths.map((path, idx) => (
            <path key={idx} d={path.d} fill={path.color} />
          ))}
        </svg>
        <div style={styles.pieCenter}>
          <span style={styles.pieTotal}>{total}</span>
          <span style={styles.pieTotalLabel}>总计</span>
        </div>
      </div>
      <div style={styles.pieLegend}>
        {data.map((item, idx) => (
          <div key={idx} style={styles.legendItem}>
            <span style={{ ...styles.legendDot, backgroundColor: item.color }} />
            <span style={styles.legendLabel}>{item.label}</span>
            <span style={styles.legendValue}>
              {item.value} ({total > 0 ? ((item.value / total) * 100).toFixed(1) : 0}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Metric Card Component
 */
interface MetricCardProps {
  title: string
  value: string | number
  subtitle?: string
  color?: string
  icon?: string
}

function MetricCard({ title, value, subtitle, color = '#333', icon }: MetricCardProps) {
  return (
    <div style={styles.metricCard}>
      <div style={styles.metricHeader}>
        {icon && <span style={styles.metricIcon}>{icon}</span>}
        <span style={styles.metricTitle}>{title}</span>
      </div>
      <div style={{ ...styles.metricValue, color }}>{value}</div>
      {subtitle && <div style={styles.metricSubtitle}>{subtitle}</div>}
    </div>
  )
}

/**
 * Top Stuck List Component
 */
interface TopStuckListProps {
  requests: { id: string; title: string; stuckDays: number }[]
}

function TopStuckList({ requests }: TopStuckListProps) {
  if (!requests || requests.length === 0) {
    return (
      <div style={styles.chartCard}>
        <div style={styles.chartTitle}>卡住最久 TOP 5</div>
        <div style={styles.emptyText}>暂无卡住申请</div>
      </div>
    )
  }

  return (
    <div style={styles.chartCard}>
      <div style={styles.chartTitle}>卡住最久 TOP 5</div>
      <div style={styles.stuckList}>
        {requests.slice(0, 5).map((req, idx) => (
          <div key={req.id} style={styles.stuckItem}>
            <div style={styles.stuckRankContainer}>
              <span
                style={{
                  ...styles.stuckRank,
                  backgroundColor: idx === 0 ? '#f44336' : idx === 1 ? '#ff9800' : '#ffeb3b',
                }}
              >
                {idx + 1}
              </span>
            </div>
            <div style={styles.stuckInfo}>
              <span style={styles.stuckTitle} title={req.title}>
                {req.title.length > 25 ? req.title.substring(0, 25) + '...' : req.title}
              </span>
              <span style={styles.stuckDaysText}>已卡住 {req.stuckDays} 天</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Recent Activity Component
 */
interface RecentActivity {
  type: string
  description: string
  timestamp: string
}

interface RecentActivityListProps {
  activities: RecentActivity[]
}

function RecentActivityList({ activities }: RecentActivityListProps) {
  if (!activities || activities.length === 0) {
    return (
      <div style={styles.chartCard}>
        <div style={styles.chartTitle}>最近活动</div>
        <div style={styles.emptyText}>暂无活动记录</div>
      </div>
    )
  }

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp)
    const now = new Date()
    const diff = now.getTime() - date.getTime()
    const hours = Math.floor(diff / (1000 * 60 * 60))
    if (hours < 1) return '刚刚'
    if (hours < 24) return `${hours}小时前`
    const days = Math.floor(hours / 24)
    return `${days}天前`
  }

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'sign':
        return '✅'
      case 'reminder':
        return '🔔'
      case 'create':
        return '🆕'
      case 'overdue':
        return '⚠️'
      default:
        return '📋'
    }
  }

  return (
    <div style={styles.chartCard}>
      <div style={styles.chartTitle}>最近活动</div>
      <div style={styles.activityList}>
        {activities.slice(0, 8).map((activity, idx) => (
          <div key={idx} style={styles.activityItem}>
            <span style={styles.activityIcon}>{getActivityIcon(activity.type)}</span>
            <span style={styles.activityDesc}>{activity.description}</span>
            <span style={styles.activityTime}>{formatTime(activity.timestamp)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ============== Main Stats Page ==============

function formatDuration(minutes: number): string {
  if (minutes < 60) {
    return `${minutes}分钟`
  }
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  if (hours < 24) {
    return mins > 0 ? `${hours}小时${mins}分钟` : `${hours}小时`
  }
  const days = Math.floor(hours / 24)
  const remainingHours = hours % 24
  return remainingHours > 0 ? `${days}天${remainingHours}小时` : `${days}天`
}

function Stats() {
  const { connectionStatus } = useAppStore()
  const lastUpdateTime = new Date()

  const {
    data: stats,
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useQuery<StatsSummary>({
    queryKey: ['stats'],
    queryFn: () => apiClient.getStats(),
    refetchInterval: 60000,
  })

  // Transform stats data for charts
  const statusPieData: { label: string; value: number; color: string }[] = stats?.byStatus
    ? [
        { label: '待处理', value: stats.byStatus.pending || 0, color: '#ff9800' },
        { label: '进行中', value: stats.byStatus.in_progress || 0, color: '#2196f3' },
        { label: '已完成', value: stats.byStatus.completed || 0, color: '#4caf50' },
        { label: '已取消', value: stats.byStatus.cancelled || 0, color: '#9e9e9e' },
      ]
    : []

  const departmentBarData: { label: string; value: number; color?: string }[] = stats?.byDepartment
    ? Object.entries(stats.byDepartment)
        .map(([dept, count]) => ({
          label: dept,
          value: count as number,
        }))
        .sort((a, b) => b.value - a.value)
    : []

  const overdueRatePercent = stats?.overdueRate ? (stats.overdueRate * 100).toFixed(1) : '0.0'

  return (
    <div style={styles.layout}>
      <Sidebar />

      <main style={styles.main}>
        <header style={styles.header}>
          <div style={styles.headerLeft}>
            <h1 style={styles.pageTitle}>数据统计</h1>
            <p style={styles.pageSubtitle}>会签数据全景分析</p>
          </div>
          <div style={styles.headerRight}>
            <ConnectionStatus lastUpdateTime={lastUpdateTime} />
            <button
              onClick={() => refetch()}
              disabled={isRefetching}
              style={{
                ...styles.refreshButton,
                opacity: isRefetching ? 0.6 : 1,
              }}
            >
              {isRefetching ? '刷新中...' : '刷新数据'}
            </button>
          </div>
        </header>

        {isLoading && (
          <div style={styles.loadingContainer}>
            <div style={styles.loadingText}>加载统计数据...</div>
          </div>
        )}

        {isError && (
          <div style={styles.errorContainer}>
            <div style={styles.errorText}>加载失败，请检查服务器连接</div>
            <button onClick={() => refetch()} style={styles.retryButton}>
              重试
            </button>
          </div>
        )}

        {stats && !isLoading && !isError && (
          <div style={styles.content}>
            {/* KPI Cards Row */}
            <div style={styles.kpiRow}>
              <MetricCard
                title="总会签申请"
                value={stats.total || 0}
                icon="📋"
                color="#333"
              />
              <MetricCard
                title="超时率"
                value={`${overdueRatePercent}%`}
                icon="⚠️"
                color={
                  parseFloat(overdueRatePercent) > 20
                    ? '#f44336'
                    : parseFloat(overdueRatePercent) > 10
                      ? '#ff9800'
                      : '#4caf50'
                }
                subtitle={
                  parseFloat(overdueRatePercent) > 20
                    ? '需要重点关注'
                    : parseFloat(overdueRatePercent) > 10
                      ? '略有超时'
                      : '正常范围'
                }
              />
              <MetricCard
                title="平均处理时间"
                value={formatDuration(stats.averageProcessingTime || 0)}
                icon="⏱️"
                color="#ff9800"
              />
              <MetricCard
                title="部门数量"
                value={departmentBarData.length}
                icon="🏢"
                color="#9c27b0"
              />
            </div>

            {/* Charts Row 1 */}
            <div style={styles.chartsRow}>
              <StatusPieChart title="会签状态分布" data={statusPieData} />
              <AsciiBarChart
                title="各部门会签数量"
                data={departmentBarData}
                unit=" 条"
              />
            </div>

            {/* Charts Row 2 */}
            <div style={styles.chartsRow}>
              <TopStuckList requests={stats.topStuckRequests || []} />
              <RecentActivityList activities={stats.recentActivity || []} />
            </div>

            {/* Summary Table */}
            <div style={styles.summarySection}>
              <div style={styles.chartTitle}>各部门会签明细</div>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.tableHeaderRow}>
                    <th style={styles.tableHeader}>部门</th>
                    <th style={styles.tableHeader}>会签数量</th>
                    <th style={styles.tableHeader}>占比</th>
                    <th style={styles.tableHeader}>占比条形</th>
                  </tr>
                </thead>
                <tbody>
                  {departmentBarData.map((dept, idx) => {
                    const percentage =
                      stats.total > 0 ? ((dept.value / stats.total) * 100).toFixed(1) : '0.0'
                    const barWidth = Math.round((dept.value / Math.max(...departmentBarData.map((d) => d.value), 1)) * 100)
                    return (
                      <tr key={idx} style={styles.tableRow}>
                        <td style={styles.tableCell}>{dept.label}</td>
                        <td style={styles.tableCell}>{dept.value}</td>
                        <td style={styles.tableCell}>{percentage}%</td>
                        <td style={styles.tableCell}>
                          <div style={styles.tableBar}>
                            <div
                              style={{
                                ...styles.tableBarFill,
                                width: `${barWidth}%`,
                              }}
                            />
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  layout: {
    display: 'flex',
    minHeight: '100vh',
    backgroundColor: '#f5f5f5',
  },
  main: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: '20px 24px 16px',
    backgroundColor: '#fff',
    borderBottom: '1px solid #e0e0e0',
    gap: '20px',
    flexWrap: 'wrap',
  },
  headerLeft: {
    flex: 1,
  },
  headerRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  pageTitle: {
    margin: 0,
    fontSize: '22px',
    fontWeight: 'bold',
    color: '#333',
  },
  pageSubtitle: {
    margin: '4px 0 0',
    fontSize: '13px',
    color: '#888',
  },
  refreshButton: {
    padding: '8px 16px',
    backgroundColor: '#4fc3f7',
    color: '#fff',
    border: 'none',
    borderRadius: '6px',
    fontSize: '13px',
    cursor: 'pointer',
    fontWeight: 500,
  },
  loadingContainer: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    padding: '60px',
    backgroundColor: '#fff',
    margin: '20px',
    borderRadius: '8px',
  },
  loadingText: {
    fontSize: '16px',
    color: '#888',
  },
  errorContainer: {
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    padding: '60px',
    backgroundColor: '#fff',
    margin: '20px',
    borderRadius: '8px',
    gap: '16px',
  },
  errorText: {
    fontSize: '16px',
    color: '#f44336',
  },
  retryButton: {
    padding: '8px 20px',
    backgroundColor: '#4fc3f7',
    color: '#fff',
    border: 'none',
    borderRadius: '6px',
    fontSize: '14px',
    cursor: 'pointer',
  },
  content: {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
  },
  kpiRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: '16px',
  },
  metricCard: {
    backgroundColor: '#fff',
    borderRadius: '8px',
    padding: '20px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
  },
  metricHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginBottom: '12px',
  },
  metricIcon: {
    fontSize: '18px',
  },
  metricTitle: {
    fontSize: '13px',
    color: '#888',
    fontWeight: 500,
  },
  metricValue: {
    fontSize: '32px',
    fontWeight: 'bold',
    marginBottom: '4px',
  },
  metricSubtitle: {
    fontSize: '12px',
    color: '#888',
  },
  chartsRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))',
    gap: '16px',
  },
  chartCard: {
    backgroundColor: '#fff',
    borderRadius: '8px',
    padding: '20px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
  },
  chartTitle: {
    fontSize: '15px',
    fontWeight: 600,
    color: '#333',
    marginBottom: '16px',
  },
  emptyText: {
    fontSize: '13px',
    color: '#888',
    textAlign: 'center',
    padding: '20px',
  },
  asciiChart: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  asciiRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    fontFamily: 'monospace',
    fontSize: '12px',
  },
  asciiLabel: {
    width: '80px',
    textAlign: 'right',
    color: '#666',
    flexShrink: 0,
  },
  asciiBar: {
    flex: 1,
    fontSize: '14px',
  },
  asciiValue: {
    width: '60px',
    color: '#888',
    fontSize: '11px',
    textAlign: 'right',
  },
  pieContainer: {
    position: 'relative',
    width: '140px',
    height: '140px',
    margin: '0 auto 16px',
  },
  pieSvg: {
    transform: 'rotate(0deg)',
  },
  pieCenter: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    textAlign: 'center',
  },
  pieTotal: {
    display: 'block',
    fontSize: '24px',
    fontWeight: 'bold',
    color: '#333',
  },
  pieTotalLabel: {
    fontSize: '11px',
    color: '#888',
  },
  pieLegend: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  legendItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '12px',
  },
  legendDot: {
    width: '10px',
    height: '10px',
    borderRadius: '2px',
    flexShrink: 0,
  },
  legendLabel: {
    flex: 1,
    color: '#666',
  },
  legendValue: {
    color: '#333',
    fontWeight: 500,
  },
  stuckList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  stuckItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '10px',
    backgroundColor: '#fafafa',
    borderRadius: '6px',
  },
  stuckRankContainer: {
    flexShrink: 0,
  },
  stuckRank: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '24px',
    height: '24px',
    borderRadius: '50%',
    color: '#fff',
    fontSize: '12px',
    fontWeight: 'bold',
  },
  stuckInfo: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  },
  stuckTitle: {
    fontSize: '13px',
    color: '#333',
  },
  stuckDaysText: {
    fontSize: '11px',
    color: '#f44336',
  },
  activityList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  activityItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '8px',
    backgroundColor: '#fafafa',
    borderRadius: '6px',
    fontSize: '12px',
  },
  activityIcon: {
    fontSize: '14px',
  },
  activityDesc: {
    flex: 1,
    color: '#333',
  },
  activityTime: {
    color: '#888',
    fontSize: '11px',
    flexShrink: 0,
  },
  summarySection: {
    backgroundColor: '#fff',
    borderRadius: '8px',
    padding: '20px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    marginTop: '12px',
  },
  tableHeaderRow: {
    backgroundColor: '#f5f5f5',
  },
  tableHeader: {
    padding: '10px 12px',
    textAlign: 'left',
    fontSize: '12px',
    fontWeight: 600,
    color: '#666',
    borderBottom: '1px solid #e0e0e0',
  },
  tableRow: {
    borderBottom: '1px solid #f0f0f0',
  },
  tableCell: {
    padding: '10px 12px',
    fontSize: '13px',
    color: '#333',
  },
  tableBar: {
    width: '100%',
    height: '8px',
    backgroundColor: '#f0f0f0',
    borderRadius: '4px',
    overflow: 'hidden',
  },
  tableBarFill: {
    height: '100%',
    backgroundColor: '#4fc3f7',
    borderRadius: '4px',
    transition: 'width 0.3s ease',
  },
}

export default Stats