import React from 'react'
import { useAppStore } from '../store/useAppStore'

interface ConnectionStatusProps {
  lastUpdateTime?: Date | null
}

export function ConnectionStatus({ lastUpdateTime }: ConnectionStatusProps) {
  const connectionStatus = useAppStore((state) => state.connectionStatus)

  const getStatusConfig = () => {
    switch (connectionStatus) {
      case 'connected':
        return {
          color: '#4caf50',
          bg: '#e8f5e9',
          text: '已连接',
          icon: '🟢',
        }
      case 'reconnecting':
        return {
          color: '#ff9800',
          bg: '#fff3e0',
          text: '重新连接中...',
          icon: '🟡',
        }
      case 'disconnected':
      default:
        return {
          color: '#f44336',
          bg: '#ffebee',
          text: '已断开',
          icon: '🔴',
        }
    }
  }

  const config = getStatusConfig()

  const formatTime = (date: Date | null | undefined) => {
    if (!date) return '--'
    return date.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '8px 16px',
        backgroundColor: config.bg,
        borderRadius: '6px',
        fontSize: '12px',
      }}
    >
      <span style={styles.icon}>{config.icon}</span>
      <span style={{ color: config.color, fontWeight: 500 }}>
        {config.text}
      </span>
      {lastUpdateTime && (
        <span style={styles.lastUpdate}>
          最后更新: {formatTime(lastUpdateTime)}
        </span>
      )}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  icon: {
    fontSize: '10px',
  },
  lastUpdate: {
    color: '#888',
    marginLeft: '8px',
  },
}

export default ConnectionStatus