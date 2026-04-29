import { useParams, Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '../api/client'
import type { SignRequest, SignNode, NodeStatus } from '../../shared/types'

function getNodeStatusColor(status: NodeStatus): string {
  switch (status) {
    case 'waiting': return '#909399'
    case 'active': return '#409EFF'
    case 'completed': return '#67C23A'
    case 'skipped': return '#E6A23C'
    case 'overdue': return '#F56C6C'
    default: return '#909399'
  }
}

function getNodeStatusText(status: NodeStatus): string {
  switch (status) {
    case 'waiting': return '等待中'
    case 'active': return '处理中'
    case 'completed': return '已完成'
    case 'skipped': return '已跳过'
    case 'overdue': return '已超时'
    default: return '未知'
  }
}

function formatWaitingTime(minutes?: number): string {
  if (!minutes) return '-'
  if (minutes < 60) return `${Math.round(minutes)}分钟`
  if (minutes < 1440) {
    const hours = Math.floor(minutes / 60)
    const mins = Math.round(minutes % 60)
    return mins > 0 ? `${hours}小时${mins}分` : `${hours}小时`
  }
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  return hours > 0 ? `${days}天${hours}小时` : `${days}天`
}

function formatDate(dateString: string): string {
  const date = new Date(dateString)
  return date.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function getStatusText(status: string): string {
  switch (status) {
    case 'pending': return '待处理'
    case 'in_progress': return '进行中'
    case 'completed': return '已完成'
    case 'cancelled': return '已取消'
    default: return '未知'
  }
}

function getStatusColor(status: string): string {
  switch (status) {
    case 'pending': return '#909399'
    case 'in_progress': return '#409EFF'
    case 'completed': return '#67C23A'
    case 'cancelled': return '#F56C6C'
    default: return '#909399'
  }
}

function NodeCard({ node, requestId }: { node: SignNode; requestId: string }) {
  const { data: updateData, refetch } = useQuery({
    queryKey: ['signrequest', requestId],
    queryFn: () => apiClient.getSignRequestById(requestId),
    enabled: false,
  })

  const isOverdue = node.status === 'overdue' || (node.status === 'active' && node.actualDuration && node.actualDuration > node.expectedDuration * 1.5)
  const waitingMinutes = node.actualDuration || Math.floor((Date.now() - new Date(node.enteredAt).getTime()) / 60000)

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'stretch',
        marginBottom: '0',
      }}
    >
      {/* Timeline connector */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginRight: '16px' }}>
        <div
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            backgroundColor: getNodeStatusColor(node.status),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontSize: '14px',
            fontWeight: 600,
            zIndex: 1,
          }}
        >
          {node.status === 'completed' ? '✓' : node.status === 'skipped' ? '∅' : node.status === 'overdue' ? '!' : '○'}
        </div>
        {node.status !== 'completed' && node.status !== 'skipped' && (
          <div
            style={{
              width: '2px',
              flex: 1,
              backgroundColor: '#e4e7ed',
              minHeight: '80px',
            }}
          />
        )}
      </div>

      {/* Node content */}
      <div
        style={{
          flex: 1,
          background: '#fff',
          borderRadius: '8px',
          padding: '16px',
          marginBottom: '16px',
          border: `2px solid ${isOverdue ? '#F56C6C' : node.status === 'completed' ? '#67C23A' : '#e4e7ed'}`,
          boxShadow: isOverdue ? '0 2px 8px rgba(245,108,108,0.2)' : 'none',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
          <div>
            <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: '#303133' }}>{node.name}</h4>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#909399' }}>
              {node.assignee} · {node.department}
            </p>
          </div>
          <span
            style={{
              display: 'inline-block',
              padding: '4px 12px',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: 500,
              backgroundColor: getNodeStatusColor(node.status),
              color: '#fff',
            }}
          >
            {getNodeStatusText(node.status)}
          </span>
        </div>

        {/* Time info */}
        <div style={{ display: 'flex', gap: '16px', fontSize: '13px', color: '#606266', marginBottom: '8px' }}>
          <span>进入时间: {formatDate(node.enteredAt)}</span>
          {node.completedAt && <span>完成时间: {formatDate(node.completedAt)}</span>}
        </div>

        {/* Duration info */}
        <div style={{ display: 'flex', gap: '16px', fontSize: '13px', color: '#606266', marginBottom: node.comment ? '8px' : '0' }}>
          <span>期望时长: {formatWaitingTime(node.expectedDuration)}</span>
          <span>停留时长: <span style={{ color: isOverdue ? '#F56C6C' : '#409EFF', fontWeight: 600 }}>{formatWaitingTime(waitingMinutes)}</span></span>
          {isOverdue && <span style={{ color: '#F56C6C', fontWeight: 600 }}>⚠️ 已超时</span>}
        </div>

        {node.comment && (
          <div
            style={{
              marginTop: '8px',
              padding: '8px 12px',
              background: '#f4f4f5',
              borderRadius: '4px',
              fontSize: '13px',
              color: '#606266',
              borderLeft: '3px solid #409EFF',
            }}
          >
            意见: {node.comment}
          </div>
        )}
      </div>
    </div>
  )
}

function StuckAnalysis({ request }: { request: SignRequest }) {
  const stuckNodes = request.nodes.filter(n => n.status === 'waiting' || n.status === 'active' || n.status === 'overdue')

  if (stuckNodes.length === 0) {
    return (
      <div style={{
        background: '#f0f9eb',
        borderRadius: '8px',
        padding: '16px',
        marginTop: '16px',
        border: '2px solid #67C23A',
      }}>
        <h4 style={{ margin: '0 0 8px', color: '#67C23A', fontSize: '14px' }}>✓ 会签已完成</h4>
        <p style={{ margin: 0, fontSize: '13px', color: '#606266' }}>所有节点均已完成签字。</p>
      </div>
    )
  }

  const overdueNodes = stuckNodes.filter(n => n.status === 'overdue')
  const activeNodes = stuckNodes.filter(n => n.status === 'active')
  const waitingNodes = stuckNodes.filter(n => n.status === 'waiting')

  return (
    <div style={{
      background: '#fef0f0',
      borderRadius: '8px',
      padding: '16px',
      marginTop: '16px',
      border: '2px solid #F56C6C',
    }}>
      <h4 style={{ margin: '0 0 12px', color: '#F56C6C', fontSize: '14px' }}>⚠️ 卡住原因分析</h4>

      {overdueNodes.length > 0 && (
        <div style={{ marginBottom: '8px' }}>
          <p style={{ margin: '0 0 4px', fontSize: '13px', color: '#F56C6C', fontWeight: 600 }}>
            🔴 超时节点 ({overdueNodes.length})
          </p>
          <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '13px', color: '#606266' }}>
            {overdueNodes.map(n => (
              <li key={n.id}>{n.name}（{n.assignee}）- 已超时{formatWaitingTime(n.actualDuration)}</li>
            ))}
          </ul>
        </div>
      )}

      {activeNodes.length > 0 && (
        <div style={{ marginBottom: '8px' }}>
          <p style={{ margin: '0 0 4px', fontSize: '13px', color: '#E6A23C', fontWeight: 600 }}>
            🟡 处理中节点 ({activeNodes.length})
          </p>
          <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '13px', color: '#606266' }}>
            {activeNodes.map(n => (
              <li key={n.id}>{n.name}（{n.assignee}）- 处理中{formatWaitingTime(n.actualDuration)}</li>
            ))}
          </ul>
        </div>
      )}

      {waitingNodes.length > 0 && (
        <div>
          <p style={{ margin: '0 0 4px', fontSize: '13px', color: '#909399', fontWeight: 600 }}>
            ⚪ 等待中节点 ({waitingNodes.length})
          </p>
          <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '13px', color: '#606266' }}>
            {waitingNodes.map(n => (
              <li key={n.id}>{n.name}（{n.assignee}）- 等待签字</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function ActionButtons({ request }: { request: SignRequest }) {
  const navigate = useNavigate()
  const nextNode = request.nodes.find(n => n.status === 'waiting' || n.status === 'active' || n.status === 'overdue')

  return (
    <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
      {nextNode && (
        <button
          onClick={() => {/* TODO: Open reminder modal */}}
          style={{
            padding: '10px 20px',
            fontSize: '14px',
            background: '#409EFF',
            color: '#fff',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          催办 {nextNode.assignee}
        </button>
      )}
      <button
        onClick={() => navigate('/')}
        style={{
          padding: '10px 20px',
          fontSize: '14px',
          background: '#fff',
          color: '#606266',
          border: '1px solid #dcdfe6',
          borderRadius: '4px',
          cursor: 'pointer',
        }}
      >
        返回列表
      </button>
    </div>
  )
}

function RequestHeader({ request }: { request: SignRequest }) {
  return (
    <div style={{ marginBottom: '24px' }}>
      <Link to="/" style={{ color: '#409EFF', textDecoration: 'none', fontSize: '14px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
        ← 返回
      </Link>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: '16px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 600, color: '#303133' }}>{request.title}</h1>
          <p style={{ margin: '8px 0 0', fontSize: '14px', color: '#909399' }}>
            申请人: {request.applicant} · {request.department} · 创建于 {formatDate(request.createdAt)}
          </p>
        </div>
        <span
          style={{
            display: 'inline-block',
            padding: '6px 16px',
            borderRadius: '4px',
            fontSize: '14px',
            fontWeight: 500,
            backgroundColor: getStatusColor(request.status),
            color: '#fff',
          }}
        >
          {getStatusText(request.status)}
        </span>
      </div>
      {request.summary && (
        <div style={{
          marginTop: '16px',
          padding: '12px 16px',
          background: '#f4f4f5',
          borderRadius: '6px',
          fontSize: '14px',
          color: '#606266',
        }}>
          {request.summary}
        </div>
      )}
    </div>
  )
}

function NodeTimeline({ nodes, requestId }: { nodes: SignNode[]; requestId: string }) {
  return (
    <div style={{ marginTop: '24px' }}>
      <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: 600, color: '#303133' }}>签字节点时间线</h3>
      {nodes.map((node, index) => (
        <NodeCard key={node.id} node={node} requestId={requestId} />
      ))}
    </div>
  )
}

export default function SignRequestDetail() {
  const { id } = useParams<{ id: string }>()

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['signrequest', id],
    queryFn: () => apiClient.getSignRequestById(id!),
    enabled: !!id,
  })

  if (!id) {
    return (
      <div style={{ padding: '20px' }}>
        <p style={{ color: '#F56C6C' }}>缺少申请ID参数</p>
        <Link to="/" style={{ color: '#409EFF' }}>返回列表</Link>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div style={{ padding: '20px', textAlign: 'center' }}>
        <p style={{ color: '#909399' }}>加载中...</p>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div style={{ padding: '20px' }}>
        <p style={{ color: '#F56C6C' }}>加载失败: {error instanceof Error ? error.message : '未知错误'}</p>
        <Link to="/" style={{ color: '#409EFF' }}>返回列表</Link>
      </div>
    )
  }

  const request: SignRequest = data.data || data

  return (
    <div style={{ padding: '20px', maxWidth: '900px', margin: '0 auto' }}>
      <RequestHeader request={request} />
      <NodeTimeline nodes={request.nodes} requestId={id} />
      <StuckAnalysis request={request} />
      <ActionButtons request={request} />
    </div>
  )
}