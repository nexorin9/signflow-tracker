import React, { useEffect, useState, useCallback } from 'react'
import { apiClient } from '../api/client'
import { useAppStore } from '../store/useAppStore'
import type { ReminderTemplate } from '../../../shared/types'

interface ReminderData {
  id: string
  card: ReminderTemplate
  text: string
}

interface SendResult {
  success: boolean
  message: string
  printContent?: string
}

export const ReminderModal: React.FC = () => {
  const reminderModal = useAppStore((state) => state.reminderModal)
  const closeReminderModal = useAppStore((state) => state.closeReminderModal)

  const [reminderData, setReminderData] = useState<ReminderData | null>(null)
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendResult, setSendResult] = useState<SendResult | null>(null)
  const [copySuccess, setCopySuccess] = useState(false)
  const [selectedType, setSelectedType] = useState<'normal' | 'urgent' | 'critical'>('normal')

  // Fetch reminder data when modal opens
  useEffect(() => {
    if (reminderModal.isOpen && reminderModal.requestId && reminderModal.nodeId) {
      fetchReminderData()
    }
  }, [reminderModal.isOpen, reminderModal.requestId, reminderModal.nodeId])

  const fetchReminderData = async () => {
    if (!reminderModal.requestId || !reminderModal.nodeId) return

    setLoading(true)
    setSendResult(null)
    try {
      const response = await apiClient.createReminder(
        reminderModal.requestId,
        reminderModal.nodeId,
        selectedType
      )
      setReminderData({
        id: (response as any).reminder?.id || (response as any).id || '',
        card: response.card as ReminderTemplate,
        text: response.text,
      })
    } catch (error) {
      console.error('Failed to fetch reminder data:', error)
      setSendResult({
        success: false,
        message: '获取催办数据失败',
      })
    } finally {
      setLoading(false)
    }
  }

  const handleClose = useCallback(() => {
    setReminderData(null)
    setSendResult(null)
    setCopySuccess(false)
    closeReminderModal()
  }, [closeReminderModal])

  const handleSendWechat = async () => {
    if (!reminderData) return
    setSending(true)
    setSendResult(null)
    try {
      const result = await apiClient.sendReminder(reminderData.id, 'wechat')
      setSendResult({
        success: result.success,
        message: result.message,
      })
    } catch (error) {
      setSendResult({
        success: false,
        message: '推送企业微信失败',
      })
    } finally {
      setSending(false)
    }
  }

  const handleSendDingtalk = async () => {
    if (!reminderData) return
    setSending(true)
    setSendResult(null)
    try {
      const result = await apiClient.sendReminder(reminderData.id, 'dingtalk')
      setSendResult({
        success: result.success,
        message: result.message,
      })
    } catch (error) {
      setSendResult({
        success: false,
        message: '推送钉钉失败',
      })
    } finally {
      setSending(false)
    }
  }

  const handleCopyToClipboard = async () => {
    if (!reminderData) return
    try {
      await navigator.clipboard.writeText(reminderData.text)
      setCopySuccess(true)
      setTimeout(() => setCopySuccess(false), 2000)
    } catch (error) {
      console.error('Failed to copy:', error)
    }
  }

  const handlePrint = async () => {
    if (!reminderData) return
    setSending(true)
    setSendResult(null)
    try {
      const result = await apiClient.sendReminder(reminderData.id, 'print')
      if (result.success && (result as any).printContent) {
        const printContent = (result as any).printContent
        // Open print dialog with content
        const printWindow = window.open('', '_blank')
        if (printWindow) {
          printWindow.document.write(`
            <html>
              <head>
                <title>催办通知单</title>
                <style>
                  body {
                    font-family: 'SimSun', monospace;
                    white-space: pre;
                    padding: 20px;
                    font-size: 14px;
                  }
                </style>
              </head>
              <body>${printContent}</body>
            </html>
          `)
          printWindow.document.close()
          printWindow.print()
        }
        setSendResult({
          success: true,
          message: '打印内容已生成',
        })
      }
    } catch (error) {
      setSendResult({
        success: false,
        message: '生成打印内容失败',
      })
    } finally {
      setSending(false)
    }
  }

  const handleTypeChange = async (type: 'normal' | 'urgent' | 'critical') => {
    setSelectedType(type)
    if (reminderModal.requestId && reminderModal.nodeId) {
      setLoading(true)
      setSendResult(null)
      try {
        const response = await apiClient.createReminder(
          reminderModal.requestId,
          reminderModal.nodeId,
          type
        )
        setReminderData({
          id: (response as any).reminder?.id || (response as any).id || '',
          card: response.card as ReminderTemplate,
          text: response.text,
        })
      } catch (error) {
        console.error('Failed to fetch reminder data:', error)
        setSendResult({
          success: false,
          message: '获取催办数据失败',
        })
      } finally {
        setLoading(false)
      }
    }
  }

  const getOverdueLevelColor = (level: string): string => {
    switch (level) {
      case 'critical':
        return '#F56C6C'
      case 'warning':
        return '#E6A23C'
      default:
        return '#67C23A'
    }
  }

  const getOverdueLevelText = (level: string): string => {
    switch (level) {
      case 'critical':
        return '🔴 严重超时'
      case 'warning':
        return '🟡 超时'
      default:
        return '🟢 正常'
    }
  }

  const getPriorityText = (priority: string): string => {
    switch (priority) {
      case 'urgent':
        return '紧急'
      case 'high':
        return '高'
      case 'low':
        return '低'
      default:
        return '普通'
    }
  }

  if (!reminderModal.isOpen) {
    return null
  }

  return (
    <div style={styles.overlay} onClick={handleClose}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={styles.header}>
          <h2 style={styles.title}>催办提醒</h2>
          <button style={styles.closeButton} onClick={handleClose}>
            ✕
          </button>
        </div>

        {/* Reminder Type Selector */}
        <div style={styles.typeSelector}>
          <span style={styles.typeLabel}>催办类型：</span>
          {(['normal', 'urgent', 'critical'] as const).map((type) => (
            <button
              key={type}
              style={{
                ...styles.typeButton,
                ...(selectedType === type ? styles.typeButtonActive : {}),
              }}
              onClick={() => handleTypeChange(type)}
            >
              {type === 'normal' && '普通催办'}
              {type === 'urgent' && '紧急催办'}
              {type === 'critical' && '严重催办'}
            </button>
          ))}
        </div>

        {/* Content */}
        <div style={styles.content}>
          {loading ? (
            <div style={styles.loading}>加载中...</div>
          ) : reminderData ? (
            <ReminderPreview
              card={reminderData.card}
              text={reminderData.text}
              getOverdueLevelColor={getOverdueLevelColor}
              getOverdueLevelText={getOverdueLevelText}
              getPriorityText={getPriorityText}
            />
          ) : (
            <div style={styles.error}>无法加载催办数据</div>
          )}
        </div>

        {/* Send Result */}
        {sendResult && (
          <div
            style={{
              ...styles.sendResult,
              backgroundColor: sendResult.success ? '#f0f9eb' : '#fef0f0',
              borderColor: sendResult.success ? '#67C23A' : '#F56C6C',
            }}
          >
            <span
              style={{
                color: sendResult.success ? '#67C23A' : '#F56C6C',
                fontWeight: 500,
              }}
            >
              {sendResult.success ? '✓ ' : '✕ '}
              {sendResult.message}
            </span>
          </div>
        )}

        {/* Actions */}
        <div style={styles.actions}>
          <button
            style={styles.actionButton}
            onClick={handleCopyToClipboard}
            disabled={!reminderData || sending}
          >
            {copySuccess ? '✓ 已复制' : '📋 复制文本'}
          </button>
          <button
            style={{ ...styles.actionButton, ...styles.wechatButton }}
            onClick={handleSendWechat}
            disabled={!reminderData || sending}
          >
            💬 发送企业微信
          </button>
          <button
            style={{ ...styles.actionButton, ...styles.dingtalkButton }}
            onClick={handleSendDingtalk}
            disabled={!reminderData || sending}
          >
            📎 发送钉钉
          </button>
          <button
            style={{ ...styles.actionButton, ...styles.printButton }}
            onClick={handlePrint}
            disabled={!reminderData || sending}
          >
            🖨️ 打印催办单
          </button>
        </div>
      </div>
    </div>
  )
}

interface ReminderPreviewProps {
  card: ReminderTemplate
  text: string
  getOverdueLevelColor: (level: string) => string
  getOverdueLevelText: (level: string) => string
  getPriorityText: (priority: string) => string
}

const ReminderPreview: React.FC<ReminderPreviewProps> = ({
  card,
  getOverdueLevelColor,
  getOverdueLevelText,
  getPriorityText,
}) => {
  return (
    <div style={styles.preview}>
      <div
        style={{
          ...styles.previewHeader,
          borderLeftColor: getOverdueLevelColor(card.overdueLevel),
        }}
      >
        <h3 style={styles.previewTitle}>{card.title}</h3>
        <span
          style={{
            ...styles.previewBadge,
            backgroundColor: getOverdueLevelColor(card.overdueLevel),
          }}
        >
          {getOverdueLevelText(card.overdueLevel)}
        </span>
      </div>

      <div style={styles.previewBody}>
        <div style={styles.previewRow}>
          <span style={styles.previewLabel}>会签申请：</span>
          <span style={styles.previewValue}>{card.requestTitle}</span>
        </div>
        <div style={styles.previewRow}>
          <span style={styles.previewLabel}>当前节点：</span>
          <span style={styles.previewValue}>{card.nodeName}</span>
        </div>
        <div style={styles.previewRow}>
          <span style={styles.previewLabel}>负责人：</span>
          <span style={styles.previewValue}>{card.assignee}</span>
        </div>
        <div style={styles.previewRow}>
          <span style={styles.previewLabel}>部门：</span>
          <span style={styles.previewValue}>{card.department}</span>
        </div>
        <div style={styles.previewRow}>
          <span style={styles.previewLabel}>等待时间：</span>
          <span style={styles.previewValue}>{card.waitingTime}</span>
        </div>
        <div style={styles.previewRow}>
          <span style={styles.previewLabel}>紧急程度：</span>
          <span style={styles.previewValue}>{getPriorityText(card.priority)}</span>
        </div>
        <div style={styles.previewRow}>
          <span style={styles.previewLabel}>建议操作：</span>
          <span style={styles.previewValue}>{card.suggestedAction}</span>
        </div>
      </div>

      <div style={styles.previewFooter}>
        <span style={styles.previewFooterText}>查看详情：{card.requestUrl || '点击查看'}</span>
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  modal: {
    backgroundColor: '#fff',
    borderRadius: '12px',
    width: '520px',
    maxWidth: '90vw',
    maxHeight: '90vh',
    overflow: 'hidden',
    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.2)',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 20px',
    borderBottom: '1px solid #e4e7ed',
    backgroundColor: '#f5f7fa',
  },
  title: {
    margin: 0,
    fontSize: '18px',
    fontWeight: 600,
    color: '#303133',
  },
  closeButton: {
    background: 'none',
    border: 'none',
    fontSize: '20px',
    color: '#909399',
    cursor: 'pointer',
    padding: '4px 8px',
    borderRadius: '4px',
  },
  typeSelector: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px 20px',
    borderBottom: '1px solid #e4e7ed',
    backgroundColor: '#fff',
  },
  typeLabel: {
    fontSize: '14px',
    color: '#606266',
  },
  typeButton: {
    padding: '6px 12px',
    fontSize: '12px',
    border: '1px solid #dcdfe6',
    borderRadius: '4px',
    backgroundColor: '#fff',
    color: '#606266',
    cursor: 'pointer',
  },
  typeButtonActive: {
    backgroundColor: '#409EFF',
    borderColor: '#409EFF',
    color: '#fff',
  },
  content: {
    padding: '20px',
    maxHeight: '400px',
    overflowY: 'auto',
  },
  loading: {
    textAlign: 'center',
    padding: '40px',
    color: '#909399',
  },
  error: {
    textAlign: 'center',
    padding: '40px',
    color: '#F56C6C',
  },
  preview: {
    border: '1px solid #e4e7ed',
    borderRadius: '8px',
    overflow: 'hidden',
  },
  previewHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 16px',
    backgroundColor: '#f5f7fa',
    borderLeft: '4px solid',
  },
  previewTitle: {
    margin: 0,
    fontSize: '16px',
    fontWeight: 600,
    color: '#303133',
  },
  previewBadge: {
    padding: '4px 8px',
    borderRadius: '4px',
    fontSize: '12px',
    color: '#fff',
  },
  previewBody: {
    padding: '16px',
  },
  previewRow: {
    display: 'flex',
    marginBottom: '10px',
    fontSize: '14px',
  },
  previewLabel: {
    color: '#909399',
    width: '90px',
    flexShrink: 0,
  },
  previewValue: {
    color: '#303133',
    flex: 1,
  },
  previewFooter: {
    padding: '10px 16px',
    backgroundColor: '#f5f7fa',
    borderTop: '1px solid #e4e7ed',
  },
  previewFooterText: {
    fontSize: '12px',
    color: '#909399',
  },
  sendResult: {
    margin: '0 20px',
    padding: '10px 16px',
    borderRadius: '6px',
    border: '1px solid',
    fontSize: '14px',
  },
  actions: {
    display: 'flex',
    gap: '10px',
    padding: '16px 20px',
    borderTop: '1px solid #e4e7ed',
    backgroundColor: '#f5f7fa',
    flexWrap: 'wrap',
  },
  actionButton: {
    flex: 1,
    minWidth: '100px',
    padding: '10px 16px',
    fontSize: '14px',
    border: '1px solid #dcdfe6',
    borderRadius: '6px',
    backgroundColor: '#fff',
    color: '#606266',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  wechatButton: {
    backgroundColor: '#07C160',
    borderColor: '#07C160',
    color: '#fff',
  },
  dingtalkButton: {
    backgroundColor: '#1677FF',
    borderColor: '#1677FF',
    color: '#fff',
  },
  printButton: {
    backgroundColor: '#E6A23C',
    borderColor: '#E6A23C',
    color: '#fff',
  },
}

export default ReminderModal