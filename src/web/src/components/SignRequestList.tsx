import React from 'react'
import { useNavigate } from 'react-router-dom'
import type { SignRequest } from '../api/client'

interface SignRequestListProps {
  requests: SignRequest[]
  isLoading: boolean
  onReminderClick: (requestId: string, nodeId: string) => void
}

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  pending: { label: '待处理', color: '#ff9800', bg: '#fff3e0' },
  in_progress: { label: '进行中', color: '#2196f3', bg: '#e3f2fd' },
  completed: { label: '已完成', color: '#4caf50', bg: '#e8f5e9' },
  cancelled: { label: '已取消', color: '#9e9e9e', bg: '#f5f5f5' },
}

const PRIORITY_CONFIG: Record<string, { label: string; color: string }> = {
  low: { label: '低', color: '#4caf50' },
  medium: { label: '中', color: '#ff9800' },
  high: { label: '高', color: '#f44336' },
  urgent: { label: '紧急', color: '#d32f2f' },
}

function getStatusConfig(status: string) {
  return STATUS_CONFIG[status] || STATUS_CONFIG.pending
}

function getPriorityConfig(priority: string) {
  return PRIORITY_CONFIG[priority] || PRIORITY_CONFIG.medium
}

function formatTimeAgo(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)

  if (diffMins < 1) return '刚刚'
  if (diffMins < 60) return `${diffMins}分钟前`
  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}小时前`
  const diffDays = Math.floor(diffHours / 24)
  return `${diffDays}天前`
}

function calculateProgress(nodes: SignRequest['nodes']): { total: number; completed: number; percentage: number } {
  if (!nodes || nodes.length === 0) {
    return { total: 0, completed: 0, percentage: 0 }
  }
  const total = nodes.length
  const completed = nodes.filter(
    (n) => n.status === 'completed' || n.status === 'skipped'
  ).length
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0
  return { total, completed, percentage }
}

function getOverdueNode(node: SignRequest['nodes'][0]): boolean {
  if (node.status === 'completed' || node.status === 'skipped' || node.status === 'waiting') {
    return false
  }
  if (node.enteredAt && node.expectedDuration) {
    const enteredTime = new Date(node.enteredAt).getTime()
    const now = Date.now()
    const expectedMs = node.expectedDuration * 60000
    return now - enteredTime > expectedMs
  }
  return false
}

function getCurrentNode(nodes: SignRequest['nodes']) {
  return nodes.find((n) => n.status === 'active' || n.status === 'overdue')
}

export function SignRequestList({ requests, isLoading, onReminderClick }: SignRequestListProps) {
  const navigate = useNavigate()

  if (isLoading) {
    return (
      <div style={styles.container}>
        <div style={styles.loading}>加载中...</div>
      </div>
    )
  }

  if (requests.length === 0) {
    return (
      <div style={styles.container}>
        <div style={styles.empty}>
          <p style={styles.emptyText}>暂无会签申请</p>
        </div>
      </div>
    )
  }

  return (
    <div style={styles.container}>
      {requests.map((request) => {
        const statusConfig = getStatusConfig(request.status)
        const priorityConfig = getPriorityConfig(request.priority)
        const progress = calculateProgress(request.nodes)
        const currentNode = getCurrentNode(request.nodes)
        const hasOverdue = request.nodes.some(getOverdueNode)

        return (
          <div
            key={request.id}
            style={{
              ...styles.card,
              ...(hasOverdue ? styles.cardOverdue : {}),
            }}
            onClick={() => navigate(`/signrequest/${request.id}`)}
          >
            <div style={styles.cardHeader}>
              <div style={styles.titleRow}>
                <span
                  style={{
                    ...styles.statusBadge,
                    backgroundColor: statusConfig.bg,
                    color: statusConfig.color,
                  }}
                >
                  {statusConfig.label}
                </span>
                <span
                  style={{
                    ...styles.priorityBadge,
                    color: priorityConfig.color,
                  }}
                >
                  {priorityConfig.label}
                </span>
                {hasOverdue && <span style={styles.overdueTag}>⚠️ 有超时</span>}
              </div>
              <h3 style={styles.title}>{request.title}</h3>
              <div style={styles.meta}>
                <span>📋 {request.applicant}</span>
                <span>🏢 {request.department}</span>
                <span>🕐 {formatTimeAgo(request.createdAt)}</span>
              </div>
            </div>

            <div style={styles.progressSection}>
              <div style={styles.progressHeader}>
                <span style={styles.progressLabel}>进度</span>
                <span style={styles.progressText}>
                  {progress.completed}/{progress.total} ({progress.percentage}%)
                </span>
              </div>
              <div style={styles.progressBar}>
                <div
                  style={{
                    ...styles.progressFill,
                    width: `${progress.percentage}%`,
                    backgroundColor: statusConfig.color,
                  }}
                />
              </div>
            </div>

            {currentNode && (
              <div style={styles.currentNode}>
                <span style={styles.currentNodeLabel}>当前节点：</span>
                <span style={styles.currentNodeName}>{currentNode.name}</span>
                {currentNode.assignee && (
                  <span style={styles.currentNodeAssignee}>
                    → {currentNode.assignee}
                  </span>
                )}
                <button
                  style={styles.reminderButton}
                  onClick={(e) => {
                    e.stopPropagation()
                    onReminderClick(request.id, currentNode.id)
                  }}
                >
                  催办
                </button>
              </div>
            )}

            <div style={styles.cardFooter}>
              <span style={styles.nodeCount}>
                共 {request.nodes?.length || 0} 个节点
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: '20px',
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
    gap: '16px',
    backgroundColor: '#f5f5f5',
    minHeight: '400px',
  },
  loading: {
    gridColumn: '1 / -1',
    textAlign: 'center',
    padding: '60px',
    color: '#888',
    fontSize: '14px',
  },
  empty: {
    gridColumn: '1 / -1',
    textAlign: 'center',
    padding: '60px',
    color: '#888',
  },
  emptyText: {
    margin: 0,
    fontSize: '14px',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: '8px',
    padding: '16px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    cursor: 'pointer',
    transition: 'all 0.2s',
    border: '1px solid transparent',
  },
  cardOverdue: {
    border: '1px solid #ffcdd2',
    backgroundColor: '#fff8f8',
  },
  cardHeader: {
    marginBottom: '12px',
  },
  titleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginBottom: '8px',
    flexWrap: 'wrap',
  },
  statusBadge: {
    fontSize: '11px',
    padding: '2px 8px',
    borderRadius: '10px',
    fontWeight: 500,
  },
  priorityBadge: {
    fontSize: '11px',
    fontWeight: 500,
  },
  overdueTag: {
    fontSize: '11px',
    color: '#f44336',
  },
  title: {
    margin: '0 0 8px',
    fontSize: '15px',
    fontWeight: 600,
    color: '#333',
    lineHeight: 1.4,
  },
  meta: {
    display: 'flex',
    gap: '12px',
    fontSize: '12px',
    color: '#888',
    flexWrap: 'wrap',
  },
  progressSection: {
    marginBottom: '12px',
  },
  progressHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '4px',
  },
  progressLabel: {
    fontSize: '12px',
    color: '#666',
  },
  progressText: {
    fontSize: '12px',
    color: '#333',
    fontWeight: 500,
  },
  progressBar: {
    height: '6px',
    backgroundColor: '#e0e0e0',
    borderRadius: '3px',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: '3px',
    transition: 'width 0.3s',
  },
  currentNode: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 12px',
    backgroundColor: '#f5f5f5',
    borderRadius: '6px',
    marginBottom: '12px',
    fontSize: '13px',
  },
  currentNodeLabel: {
    color: '#666',
  },
  currentNodeName: {
    color: '#333',
    fontWeight: 500,
  },
  currentNodeAssignee: {
    color: '#666',
    flex: 1,
  },
  reminderButton: {
    padding: '4px 12px',
    borderRadius: '4px',
    border: 'none',
    backgroundColor: '#ff9800',
    color: '#fff',
    fontSize: '12px',
    cursor: 'pointer',
    fontWeight: 500,
  },
  cardFooter: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: '8px',
    borderTop: '1px solid #f0f0f0',
  },
  nodeCount: {
    fontSize: '12px',
    color: '#888',
  },
}

export default SignRequestList