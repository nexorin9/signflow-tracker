import React, { useEffect, useState, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { DashboardLayout } from '../components/DashboardLayout'
import { apiClient } from '../api/client'
import { useAppStore } from '../store/useAppStore'
import type { SignRequest, StatsSummary as StatsSummaryType, OverdueNode } from '../api/client'

export default function Dashboard() {
  const filters = useAppStore((state) => state.filters)
  const setConnectionStatus = useAppStore((state) => state.setConnectionStatus)
  const openReminderModal = useAppStore((state) => state.openReminderModal)

  const [isRefreshing, setIsRefreshing] = useState(false)
  const [lastUpdateTime, setLastUpdateTime] = useState<Date | null>(null)

  // Build query params from filters
  const buildQueryParams = useCallback(() => {
    const params: Record<string, string | number> = {}
    if (filters.status) params.status = filters.status
    if (filters.department) params.department = filters.department
    if (filters.sortBy) {
      params.sort = filters.sortOrder
        ? `${filters.sortBy}_${filters.sortOrder}`
        : filters.sortBy
    }
    params.pageSize = 100 // Fetch more for dashboard view
    return params
  }, [filters])

  // Fetch sign requests
  const {
    data: requestsData,
    isLoading: requestsLoading,
    refetch: refetchRequests,
  } = useQuery({
    queryKey: ['signrequests', buildQueryParams()],
    queryFn: () => apiClient.getSignRequests(buildQueryParams() as Parameters<typeof apiClient.getSignRequests>[0]),
  })

  // Fetch stats
  const {
    data: statsData,
    isLoading: statsLoading,
    refetch: refetchStats,
  } = useQuery({
    queryKey: ['stats'],
    queryFn: () => apiClient.getStats(),
  })

  // Fetch overdue nodes count
  const { data: overdueNodes } = useQuery({
    queryKey: ['overdueNodes'],
    queryFn: () => apiClient.getOverdueNodes(),
  })

  const requests: SignRequest[] = requestsData?.data || []
  const stats: StatsSummaryType | null = statsData || null
  const overdueCount = overdueNodes?.length || 0

  // Handle refresh
  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true)
    setConnectionStatus('reconnecting')
    try {
      await Promise.all([refetchRequests(), refetchStats()])
      setLastUpdateTime(new Date())
      setConnectionStatus('connected')
    } catch (error) {
      console.error('Refresh failed:', error)
      setConnectionStatus('disconnected')
    } finally {
      setIsRefreshing(false)
    }
  }, [refetchRequests, refetchStats, setConnectionStatus])

  // Initial load
  useEffect(() => {
    handleRefresh()
  }, [])

  // Handle reminder click
  const handleReminderClick = useCallback(
    (requestId: string, nodeId: string) => {
      openReminderModal(requestId, nodeId)
    },
    [openReminderModal]
  )

  return (
    <DashboardLayout
      overdueCount={overdueCount}
      stats={stats}
      statsLoading={statsLoading}
      requests={requests}
      requestsLoading={requestsLoading}
      onRefresh={handleRefresh}
      isRefreshing={isRefreshing}
      onReminderClick={handleReminderClick}
      lastUpdateTime={lastUpdateTime}
    />
  )
}