import React from 'react'
import type { StatsSummary as StatsSummaryType } from '../api/client'

interface StatsSummaryProps {
  stats: StatsSummaryType | null
  isLoading: boolean
}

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

export function StatsSummary({ stats, isLoading }: StatsSummaryProps) {
  if (isLoading || !stats) {
    return (
      <div style={styles.container}>
        <div style={styles.loading}>加载中...</div>
      </div>
    )
  }

  const totalCount = stats.total || 0
  const pendingCount = stats.byStatus?.pending || 0
  const inProgressCount = stats.byStatus?.in_progress || 0
  const completedCount = stats.byStatus?.completed || 0
  const overdueRate = (stats.overdueRate || 0) * 100
  const avgTime = stats.averageProcessingTime || 0

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.cardLabel}>总会签申请</div>
        <div style={styles.cardValue}>{totalCount}</div>
        <div style={styles.cardFooter}>
          <span style={styles.tagPending}>待处理 {pendingCount}</span>
          <span style={styles.tagInProgress}>进行中 {inProgressCount}</span>
        </div>
      </div>

      <div style={styles.card}>
        <div style={styles.cardLabel}>已完成</div>
        <div style={{ ...styles.cardValue, color: '#4caf50' }}>
          {completedCount}
        </div>
        <div style={styles.cardFooter}>
          <span style={styles.tagCompleted}>完成率 {totalCount > 0 ? ((completedCount / totalCount) * 100).toFixed(1) : 0}%</span>
        </div>
      </div>

      <div style={styles.card}>
        <div style={styles.cardLabel}>平均处理时间</div>
        <div style={{ ...styles.cardValue, color: '#ff9800' }}>
          {formatDuration(avgTime)}
        </div>
        <div style={styles.cardFooter}>
          <span style={styles.tag}>参考值</span>
        </div>
      </div>

      <div style={{ ...styles.card, ...(overdueRate > 20 ? styles.cardWarning : {}) }}>
        <div style={styles.cardLabel}>超时率</div>
        <div
          style={{
            ...styles.cardValue,
            color: overdueRate > 20 ? '#f44336' : overdueRate > 10 ? '#ff9800' : '#4caf50',
          }}
        >
          {overdueRate.toFixed(1)}%
        </div>
        <div style={styles.cardFooter}>
          <span style={overdueRate > 20 ? styles.tagCritical : styles.tag}>
            {overdueRate > 20 ? '需要关注' : overdueRate > 10 ? '略有超时' : '正常'}
          </span>
        </div>
      </div>

      {stats.topStuckRequests && stats.topStuckRequests.length > 0 && (
        <div style={{ ...styles.card, ...styles.cardWide }}>
          <div style={styles.cardLabel}>卡住最久</div>
          <div style={styles.stuckList}>
            {stats.topStuckRequests.slice(0, 3).map((req, idx) => (
              <div key={req.id} style={styles.stuckItem}>
                <span style={styles.stuckRank}>{idx + 1}</span>
                <span style={styles.stuckTitle} title={req.title}>
                  {req.title.length > 20 ? req.title.substring(0, 20) + '...' : req.title}
                </span>
                <span style={styles.stuckDays}>{req.stuckDays}天</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: '16px',
    padding: '20px',
    backgroundColor: '#f5f5f5',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: '8px',
    padding: '16px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
  },
  cardWide: {
    gridColumn: 'span 2',
  },
  cardWarning: {
    border: '2px solid #ffeb3b',
  },
  cardLabel: {
    fontSize: '12px',
    color: '#888',
    marginBottom: '8px',
    fontWeight: 500,
  },
  cardValue: {
    fontSize: '28px',
    fontWeight: 'bold',
    color: '#333',
    marginBottom: '8px',
  },
  cardFooter: {
    display: 'flex',
    gap: '8px',
    flexWrap: 'wrap',
  },
  tag: {
    fontSize: '11px',
    padding: '2px 8px',
    borderRadius: '10px',
    backgroundColor: '#e0e0e0',
    color: '#666',
  },
  tagPending: {
    fontSize: '11px',
    padding: '2px 8px',
    borderRadius: '10px',
    backgroundColor: '#fff3e0',
    color: '#ff9800',
  },
  tagInProgress: {
    fontSize: '11px',
    padding: '2px 8px',
    borderRadius: '10px',
    backgroundColor: '#e3f2fd',
    color: '#2196f3',
  },
  tagCompleted: {
    fontSize: '11px',
    padding: '2px 8px',
    borderRadius: '10px',
    backgroundColor: '#e8f5e9',
    color: '#4caf50',
  },
  tagCritical: {
    fontSize: '11px',
    padding: '2px 8px',
    borderRadius: '10px',
    backgroundColor: '#ffebee',
    color: '#f44336',
  },
  loading: {
    gridColumn: '1 / -1',
    textAlign: 'center',
    padding: '40px',
    color: '#888',
  },
  stuckList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  stuckItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '8px',
    backgroundColor: '#fafafa',
    borderRadius: '6px',
  },
  stuckRank: {
    width: '20px',
    height: '20px',
    borderRadius: '50%',
    backgroundColor: '#ff9800',
    color: '#fff',
    fontSize: '11px',
    fontWeight: 'bold',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stuckTitle: {
    flex: 1,
    fontSize: '13px',
    color: '#333',
  },
  stuckDays: {
    fontSize: '12px',
    color: '#f44336',
    fontWeight: 500,
  },
}

export default StatsSummary