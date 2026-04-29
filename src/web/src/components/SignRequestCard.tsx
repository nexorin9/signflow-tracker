import React from 'react';
import { Link } from 'react-router-dom';
import { SignRequest, SignStatus, NodeStatus } from '../../shared/types';

interface SignRequestCardProps {
  request: SignRequest & {
    waitingTime?: number;
    overdueLevel?: 'none' | 'warning' | 'critical';
    nextPendingNode?: {
      id: string;
      name: string;
      assignee: string;
      department: string;
    };
  };
  onReminderClick?: (requestId: string, nodeId: string) => void;
}

function getStatusColor(status: SignStatus): string {
  switch (status) {
    case 'pending':
      return '#909399';
    case 'in_progress':
      return '#409EFF';
    case 'completed':
      return '#67C23A';
    case 'cancelled':
      return '#F56C6C';
    default:
      return '#909399';
  }
}

function getStatusText(status: SignStatus): string {
  switch (status) {
    case 'pending':
      return '待处理';
    case 'in_progress':
      return '进行中';
    case 'completed':
      return '已完成';
    case 'cancelled':
      return '已取消';
    default:
      return '未知';
  }
}

function getNodeStatusColor(status: NodeStatus): string {
  switch (status) {
    case 'waiting':
      return '#909399';
    case 'active':
      return '#409EFF';
    case 'completed':
      return '#67C23A';
    case 'skipped':
      return '#E6A23C';
    case 'overdue':
      return '#F56C6C';
    default:
      return '#909399';
  }
}

function getNodeStatusText(status: NodeStatus): string {
  switch (status) {
    case 'waiting':
      return '等待中';
    case 'active':
      return '处理中';
    case 'completed':
      return '已完成';
    case 'skipped':
      return '已跳过';
    case 'overdue':
      return '已超时';
    default:
      return '未知';
  }
}

function getOverdueColor(level: 'none' | 'warning' | 'critical'): string {
  switch (level) {
    case 'warning':
      return '#E6A23C';
    case 'critical':
      return '#F56C6C';
    default:
      return 'transparent';
  }
}

function getProgress(request: SignRequest): { completed: number; total: number; percentage: number } {
  const total = request.nodes.length;
  const completed = request.nodes.filter(
    (n) => n.status === 'completed' || n.status === 'skipped'
  ).length;
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { completed, total, percentage };
}

function formatWaitingTime(minutes?: number): string {
  if (!minutes) return '-';
  if (minutes < 60) {
    return `${Math.round(minutes)}分钟`;
  } else if (minutes < 1440) {
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return mins > 0 ? `${hours}小时${mins}分` : `${hours}小时`;
  } else {
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    return hours > 0 ? `${days}天${hours}小时` : `${days}天`;
  }
}

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return '刚刚';
  if (diffMins < 60) return `${diffMins}分钟前`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}小时前`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}天前`;

  return date.toLocaleDateString('zh-CN');
}

export const SignRequestCard: React.FC<SignRequestCardProps> = ({ request, onReminderClick }) => {
  const progress = getProgress(request);
  const statusColor = getStatusColor(request.status);
  const overdueBg = request.overdueLevel !== 'none' ? getOverdueColor(request.overdueLevel) : 'transparent';

  const currentNode = request.nodes.find(
    (n) => n.status === 'waiting' || n.status === 'active' || n.status === 'overdue'
  );

  const handleReminderClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (currentNode && onReminderClick) {
      onReminderClick(request.id, currentNode.id);
    }
  };

  return (
    <Link
      to={`/signrequest/${request.id}`}
      style={{
        display: 'block',
        textDecoration: 'none',
        color: 'inherit',
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: '8px',
          padding: '16px',
          marginBottom: '12px',
          border: `2px solid ${request.overdueLevel !== 'none' ? getOverdueColor(request.overdueLevel) : '#e4e7ed'}`,
          transition: 'all 0.3s ease',
          cursor: 'pointer',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)';
          e.currentTarget.style.transform = 'translateY(-2px)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.boxShadow = 'none';
          e.currentTarget.style.transform = 'translateY(0)';
        }}
      >
        {/* Header: Title + Status Badge */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
          <div style={{ flex: 1 }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: '#303133' }}>
              {request.title}
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#909399' }}>
              {request.applicant} · {request.department}
            </p>
          </div>
          <span
            style={{
              display: 'inline-block',
              padding: '4px 12px',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: 500,
              backgroundColor: statusColor,
              color: '#fff',
            }}
          >
            {getStatusText(request.status)}
          </span>
        </div>

        {/* Priority & Waiting Time */}
        <div style={{ display: 'flex', gap: '12px', marginBottom: '12px', fontSize: '13px', color: '#606266' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {request.priority === 'urgent' && <span style={{ color: '#F56C6C' }}>⚡</span>}
            {request.priority === 'high' && <span style={{ color: '#E6A23C' }}>↑</span>}
            {request.priority === 'normal' && <span>○</span>}
            {request.priority === 'low' && <span>↓</span>}
            {request.priority || 'normal'}
          </span>
          <span style={{ color: '#909399' }}>|</span>
          <span>等待: {formatWaitingTime(request.waitingTime)}</span>
          {request.overdueLevel !== 'none' && (
            <>
              <span style={{ color: '#909399' }}>|</span>
              <span style={{ color: getOverdueColor(request.overdueLevel), fontWeight: 600 }}>
                {request.overdueLevel === 'critical' ? '🔴 严重超时' : '🟡 超时'}
              </span>
            </>
          )}
        </div>

        {/* Current Node */}
        {currentNode && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '8px 12px',
              background: '#f4f4f5',
              borderRadius: '6px',
              marginBottom: '12px',
              fontSize: '13px',
            }}
          >
            <span
              style={{
                display: 'inline-block',
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                backgroundColor: getNodeStatusColor(currentNode.status),
                marginRight: '8px',
              }}
            />
            <span style={{ fontWeight: 500, color: '#303133' }}>
              当前: {currentNode.name}
            </span>
            <span style={{ margin: '0 8px', color: '#c0c4cc' }}>→</span>
            <span style={{ color: '#606266' }}>
              {currentNode.assignee || '未指定'}
            </span>
            <span style={{ color: '#909399', marginLeft: 'auto' }}>
              ({currentNode.department})
            </span>
          </div>
        )}

        {/* Progress Bar */}
        <div style={{ marginBottom: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#909399', marginBottom: '4px' }}>
            <span>进度</span>
            <span>{progress.completed}/{progress.total} ({progress.percentage}%)</span>
          </div>
          <div
            style={{
              height: '6px',
              background: '#e4e7ed',
              borderRadius: '3px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${progress.percentage}%`,
                height: '100%',
                background: request.status === 'completed' ? '#67C23A' : '#409EFF',
                transition: 'width 0.3s ease',
              }}
            />
          </div>
        </div>

        {/* Footer: Time + Actions */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '12px', color: '#c0c4cc' }}>
            创建于 {formatDate(request.createdAt)}
          </span>
          {currentNode && request.status !== 'completed' && request.status !== 'cancelled' && (
            <button
              onClick={handleReminderClick}
              style={{
                padding: '6px 12px',
                fontSize: '12px',
                background: '#409EFF',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              催办
            </button>
          )}
        </div>
      </div>
    </Link>
  );
};

export default SignRequestCard;