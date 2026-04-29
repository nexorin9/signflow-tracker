const API_BASE = '/api'

interface SignRequest {
  id: string
  title: string
  applicant: string
  department: string
  createdAt: string
  updatedAt: string
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled'
  priority: 'low' | 'medium' | 'high'
  nodes: SignNode[]
  summary?: string
  remark?: string
}

interface SignNode {
  id: string
  name: string
  type: string
  typeName: string
  assignee?: string
  department?: string
  status: 'waiting' | 'active' | 'completed' | 'skipped' | 'overdue'
  enteredAt?: string
  completedAt?: string
  expectedDuration?: number
  actualDuration?: number
  comment?: string
}

interface OverdueNode extends SignNode {
  requestId: string
  requestTitle: string
  applicant: string
  department: string
  overdueMinutes: number
  overdueLevel: 'warning' | 'critical'
}

interface StatsSummary {
  total: number
  byStatus: Record<string, number>
  averageProcessingTime: number
  overdueRate: number
  byDepartment: Record<string, number>
  topStuckRequests: Array<{
    id: string
    title: string
    stuckDays: number
  }>
  recentActivity: Array<{
    type: string
    description: string
    timestamp: string
  }>
}

interface ReminderRecord {
  id: string
  requestId: string
  nodeId: string
  reminderType: 'normal' | 'urgent' | 'critical'
  createdAt: string
  content?: string
}

class ApiClient {
  private async request<T>(path: string, options?: RequestInit): Promise<T> {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    })
    if (!response.ok) {
      throw new Error(`API Error: ${response.status}`)
    }
    return response.json() as T
  }

  async getSignRequests(params?: {
    status?: string
    department?: string
    sort?: string
    page?: number
    pageSize?: number
  }): Promise<{ data: SignRequest[]; total: number }> {
    const searchParams = new URLSearchParams()
    if (params?.status) searchParams.set('status', params.status)
    if (params?.department) searchParams.set('department', params.department)
    if (params?.sort) searchParams.set('sort', params.sort)
    if (params?.page) searchParams.set('page', String(params.page))
    if (params?.pageSize) searchParams.set('pageSize', String(params.pageSize))
    const query = searchParams.toString()
    return this.request(query ? `/signrequests?${query}` : '/signrequests')
  }

  async getSignRequestById(id: string): Promise<SignRequest & {
    waitingTime: number
    overdueLevel: string
    nextPendingNode: SignNode | null
    stuckReason?: string
    nextAction?: string
    overdueNodes: SignNode[]
    progress: { total: number; completed: number; percentage: number }
  }> {
    return this.request(`/signrequests/${id}`)
  }

  async getOverdueNodes(): Promise<OverdueNode[]> {
    return this.request('/nodes/overdue')
  }

  async getStats(): Promise<StatsSummary> {
    return this.request('/stats/summary')
  }

  async createReminder(requestId: string, nodeId: string, type: 'normal' | 'urgent' | 'critical'): Promise<{
    record: ReminderRecord
    card: unknown
    text: string
  }> {
    return this.request('/reminders', {
      method: 'POST',
      body: JSON.stringify({ requestId, nodeId, type }),
    })
  }

  async sendReminder(reminderId: string, channel: 'wechat' | 'dingtalk' | 'print'): Promise<{
    success: boolean
    message: string
  }> {
    return this.request(`/reminders/send`, {
      method: 'POST',
      body: JSON.stringify({ reminderId, channel }),
    })
  }

  async updateNodeStatus(
    requestId: string,
    nodeId: string,
    status: string,
    comment?: string
  ): Promise<SignNode> {
    return this.request(`/signrequests/${requestId}/nodes/${nodeId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, comment }),
    })
  }
}

export const apiClient = new ApiClient()
export type { SignRequest, SignNode, OverdueNode, StatsSummary, ReminderRecord }