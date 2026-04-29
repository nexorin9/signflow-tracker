import React from 'react'
import { Sidebar } from './Sidebar'
import { FilterBar } from './FilterBar'
import { StatsSummary } from './StatsSummary'
import { SignRequestList } from './SignRequestList'
import { ConnectionStatus } from './ConnectionStatus'
import type { SignRequest, StatsSummary as StatsSummaryType } from '../api/client'

interface DashboardLayoutProps {
  overdueCount: number
  stats: StatsSummaryType | null
  statsLoading: boolean
  requests: SignRequest[]
  requestsLoading: boolean
  onRefresh: () => void
  isRefreshing: boolean
  onReminderClick: (requestId: string, nodeId: string) => void
  lastUpdateTime: Date | null
}

export function DashboardLayout({
  overdueCount,
  stats,
  statsLoading,
  requests,
  requestsLoading,
  onRefresh,
  isRefreshing,
  onReminderClick,
  lastUpdateTime,
}: DashboardLayoutProps) {
  return (
    <div style={styles.layout}>
      <Sidebar overdueCount={overdueCount} />

      <main style={styles.main}>
        <header style={styles.header}>
          <div style={styles.headerLeft}>
            <h1 style={styles.pageTitle}>会签进度催办透视墙</h1>
            <p style={styles.pageSubtitle}>
              实时显示多部门会签申请进度，追踪每个节点的处理状态
            </p>
          </div>
          <div style={styles.headerRight}>
            <ConnectionStatus lastUpdateTime={lastUpdateTime} />
          </div>
        </header>

        <FilterBar onRefresh={onRefresh} isRefreshing={isRefreshing} />

        <StatsSummary stats={stats} isLoading={statsLoading} />

        <div style={styles.sectionHeader}>
          <h2 style={styles.sectionTitle}>会签申请列表</h2>
          <span style={styles.requestCount}>
            共 {requests.length} 条申请
          </span>
        </div>

        <SignRequestList
          requests={requests}
          isLoading={requestsLoading}
          onReminderClick={onReminderClick}
        />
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
  sectionHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 20px 8px',
  },
  sectionTitle: {
    margin: 0,
    fontSize: '16px',
    fontWeight: 600,
    color: '#333',
  },
  requestCount: {
    fontSize: '13px',
    color: '#888',
  },
}

export default DashboardLayout