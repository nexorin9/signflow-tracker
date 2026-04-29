/**
 * 会签状态枚举
 */
export enum SignStatus {
  /** 待处理 */
  Pending = 'pending',
  /** 进行中 */
  InProgress = 'in_progress',
  /** 已完成 */
  Completed = 'completed',
  /** 已取消 */
  Cancelled = 'cancelled',
}

/**
 * 节点状态枚举
 */
export enum NodeStatus {
  /** 等待中 */
  Waiting = 'waiting',
  /** 处理中 */
  Active = 'active',
  /** 已完成 */
  Completed = 'completed',
  /** 已跳过 */
  Skipped = 'skipped',
  /** 已超时 */
  Overdue = 'overdue',
}

/**
 * 催办记录接口
 */
export interface ReminderRecord {
  /** 催办记录ID */
  id: string;
  /** 会签申请ID */
  requestId: string;
  /** 节点ID */
  nodeId: string;
  /** 催办类型 */
  reminderType: 'normal' | 'urgent' | 'critical';
  /** 催办时间 */
  createdAt: string;
  /** 催办内容 */
  content?: string;
}

/**
 * 会签节点接口
 */
export interface SignNode {
  /** 节点ID */
  id: string;
  /** 节点名称 */
  name: string;
  /** 节点类型 */
  type: 'department_head' | 'medical_affairs' | 'insurance_office' | 'finance' | 'quality_control' | 'pharmacy' | 'laboratory' | 'radiology' | 'surgery' | 'icu' | 'nursing' | 'other';
  /** 节点类型中文名 */
  typeName: string;
  /** 负责人/签字人 */
  assignee: string;
  /** 部门 */
  department: string;
  /** 节点状态 */
  status: NodeStatus;
  /** 进入该节点的时间 */
  enteredAt: string;
  /** 完成时间 */
  completedAt?: string;
  /** 期望处理时长（分钟） */
  expectedDuration: number;
  /** 实际停留时长（分钟） */
  actualDuration?: number;
  /** 意见/备注 */
  comment?: string;
}

/**
 * 会签申请单接口
 */
export interface SignRequest {
  /** 申请ID */
  id: string;
  /** 申请标题 */
  title: string;
  /** 申请人 */
  applicant: string;
  /** 申请部门 */
  department: string;
  /** 申请创建时间 */
  createdAt: string;
  /** 更新时间 */
  updatedAt: string;
  /** 会签节点列表 */
  nodes: SignNode[];
  /** 当前状态 */
  status: SignStatus;
  /** 紧急程度 */
  priority: 'low' | 'normal' | 'high' | 'urgent';
  /** 申请内容摘要 */
  summary?: string;
  /** 附件数量 */
  attachments?: number;
  /** 备注 */
  remark?: string;
}

/**
 * 会签统计摘要接口
 */
export interface SignStatsSummary {
  /** 总申请数 */
  totalCount: number;
  /** 各状态数量 */
  statusDistribution: Record<SignStatus, number>;
  /** 超时节点数 */
  overdueNodeCount: number;
  /** 超时率 */
  overdueRate: number;
  /** 平均处理时间（分钟） */
  averageProcessingTime: number;
  /** 各部门会签数量 */
  departmentStats: Record<string, number>;
  /** 卡住最久的申请 */
  topStuckRequests: SignRequest[];
  /** 最近活动 */
  recentActivity: ActivityRecord[];
}

/**
 * 活动记录接口
 */
export interface ActivityRecord {
  /** 活动ID */
  id: string;
  /** 活动类型 */
  type: 'create' | 'node_complete' | 'reminder' | 'status_change';
  /** 关联的申请ID */
  requestId: string;
  /** 关联的节点ID */
  nodeId?: string;
  /** 活动描述 */
  description: string;
  /** 活动时间 */
  createdAt: string;
}

/**
 * 催办卡片模板接口
 */
export interface ReminderTemplate {
  /** 催办标题 */
  title: string;
  /** 申请标题 */
  requestTitle: string;
  /** 当前节点名称 */
  nodeName: string;
  /** 负责人 */
  assignee: string;
  /** 部门 */
  department: string;
  /** 停留时间 */
  waitingTime: string;
  /** 超时等级 */
  overdueLevel: 'none' | 'warning' | 'critical';
  /** 紧急程度 */
  priority: 'low' | 'normal' | 'high' | 'urgent';
  /** 申请链接 */
  requestUrl?: string;
  /** 建议操作 */
  suggestedAction: string;
}

/**
 * API 查询参数接口
 */
export interface SignRequestQuery {
  /** 状态过滤 */
  status?: SignStatus;
  /** 部门过滤 */
  department?: string;
  /** 排序字段 */
  sortBy?: 'createdAt' | 'updatedAt' | 'waitingTime' | 'overdueLevel';
  /** 排序方向 */
  sortOrder?: 'asc' | 'desc';
  /** 页码 */
  page?: number;
  /** 每页数量 */
  pageSize?: number;
}

/**
 * API 分页响应接口
 */
export interface PaginatedResponse<T> {
  /** 数据列表 */
  data: T[];
  /** 总数 */
  total: number;
  /** 页码 */
  page: number;
  /** 每页数量 */
  pageSize: number;
  /** 总页数 */
  totalPages: number;
}

/**
 * 超时节点详情接口
 */
export interface OverdueNodeDetail {
  /** 节点信息 */
  node: SignNode;
  /** 所属申请 */
  request: SignRequest;
  /** 超时分钟数 */
  overdueMinutes: number;
  /** 超时等级 */
  overdueLevel: 'none' | 'warning' | 'critical';
  /** 建议催办次数 */
  suggestedReminders: number;
}
