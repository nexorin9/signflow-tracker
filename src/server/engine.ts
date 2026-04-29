/**
 * 会签状态计算引擎
 * 核心业务逻辑：计算整体状态、节点停留时间、超时检测、催办优先级
 */

import { SignRequest, SignNode, SignStatus, NodeStatus } from '../shared/types.js';

// 超时阈值（分钟），从环境变量或默认值获取
const OVERDUE_WARNING_MINUTES = parseInt(process.env.OVERDUE_WARNING_MINUTES || '1440', 10); // 24小时
const OVERDUE_CRITICAL_MINUTES = parseInt(process.env.OVERDUE_CRITICAL_MINUTES || '4320', 10); // 72小时
const STUCK_THRESHOLD_MINUTES = parseInt(process.env.STUCK_THRESHOLD_MINUTES || '10080', 10); // 7天

/**
 * 引擎事件类型
 */
export enum EngineEvent {
  /** 会签申请更新 */
  SignRequestUpdated = 'sign_request_updated',
  /** 节点状态变更 */
  NodeStatusChanged = 'node_status_changed',
  /** 超时节点检测 */
  OverdueNodeDetected = 'overdue_node_detected',
}

/**
 * 引擎事件监听器类型
 */
export type EngineEventListener = (event: EngineEvent, data: EngineEventData) => void;

/**
 * 引擎事件数据联合类型
 */
export type EngineEventData =
  | { type: EngineEvent.SignRequestUpdated; request: SignRequest; previousStatus?: string }
  | { type: EngineEvent.NodeStatusChanged; requestId: string; node: SignNode; previousStatus: string }
  | { type: EngineEvent.OverdueNodeDetected; request: SignRequest; node: SignNode };

/**
 * 引擎事件发射器类
 */
class EngineEventEmitter {
  private listeners: Set<EngineEventListener> = new Set();

  /**
   * 注册事件监听器
   */
  subscribe(listener: EngineEventListener): void {
    this.listeners.add(listener);
  }

  /**
   * 取消注册事件监听器
   */
  unsubscribe(listener: EngineEventListener): void {
    this.listeners.delete(listener);
  }

  /**
   * 发射事件
   */
  emit(event: EngineEvent, data: EngineEventData): void {
    for (const listener of this.listeners) {
      try {
        listener(event, data);
      } catch (error) {
        console.error('[EngineEventEmitter] Listener error:', error);
      }
    }
  }
}

// 全局事件发射器实例
const globalEventEmitter = new EngineEventEmitter();

/**
 * 获取引擎事件发射器
 */
export function getEngineEventEmitter(): EngineEventEmitter {
  return globalEventEmitter;
}

/**
 * 计算会签申请的整体状态
 */
export function calculateRequestStatus(request: SignRequest): SignStatus {
  const { nodes, status } = request;

  // 如果已经明确结束，直接返回
  if (status === SignStatus.Completed || status === SignStatus.Cancelled) {
    return status;
  }

  // 检查是否所有节点都已完成
  const allCompleted = nodes.every(n => n.status === NodeStatus.Completed || n.status === NodeStatus.Skipped);
  if (allCompleted) {
    return SignStatus.Completed;
  }

  // 检查是否有进行中的节点
  const anyInProgress = nodes.some(n => n.status === NodeStatus.Active);
  if (anyInProgress) {
    return SignStatus.InProgress;
  }

  // 检查是否全部等待中（尚未开始）
  const allWaiting = nodes.every(n => n.status === NodeStatus.Waiting);
  if (allWaiting) {
    return SignStatus.Pending;
  }

  // 否则为进行中（有完成有等待）
  return SignStatus.InProgress;
}

/**
 * 计算节点是否超时
 */
export function calculateNodeOverdue(node: SignNode): boolean {
  if (node.status === NodeStatus.Completed || node.status === NodeStatus.Skipped) {
    return false;
  }

  const waitingTime = calculateNodeWaitingTime(node);
  return waitingTime > node.expectedDuration;
}

/**
 * 计算节点等待时间（分钟）
 */
export function calculateNodeWaitingTime(node: SignNode): number {
  const enteredAt = new Date(node.enteredAt);
  const now = new Date();
  const diffMs = now.getTime() - enteredAt.getTime();
  return Math.floor(diffMs / (1000 * 60));
}

/**
 * 计算节点超时等级
 */
export function calculateOverdueLevel(node: SignNode): 'none' | 'warning' | 'critical' {
  if (node.status === NodeStatus.Completed || node.status === NodeStatus.Skipped) {
    return 'none';
  }

  const waitingTime = calculateNodeWaitingTime(node);

  if (waitingTime > OVERDUE_CRITICAL_MINUTES) {
    return 'critical';
  }

  if (waitingTime > OVERDUE_WARNING_MINUTES) {
    return 'warning';
  }

  return 'none';
}

/**
 * 计算催办优先级（数字越大优先级越高）
 */
export function calculateReminderPriority(request: SignRequest, node: SignNode): number {
  let priority = 0;

  // 1. 基于超时等级
  const overdueLevel = calculateOverdueLevel(node);
  if (overdueLevel === 'critical') {
    priority += 30;
  } else if (overdueLevel === 'warning') {
    priority += 15;
  }

  // 2. 基于申请紧急程度
  switch (request.priority) {
    case 'urgent':
      priority += 20;
      break;
    case 'high':
      priority += 15;
      break;
    case 'normal':
      priority += 5;
      break;
    case 'low':
      priority += 0;
      break;
  }

  // 3. 基于节点停留时间（每超1小时加1分，上限20分）
  const waitingTime = calculateNodeWaitingTime(node);
  const overdueMinutes = waitingTime - node.expectedDuration;
  if (overdueMinutes > 0) {
    priority += Math.min(20, Math.floor(overdueMinutes / 60));
  }

  // 4. 基于申请整体状态（卡住越久越优先）
  if (request.status === SignStatus.InProgress) {
    const stuckNodes = request.nodes.filter(
      n => n.status === NodeStatus.Waiting || n.status === NodeStatus.Active
    );
    priority += Math.min(15, stuckNodes.length * 3);
  }

  // 5. 基于申请创建时间（越久越优先）
  const createdAt = new Date(request.createdAt);
  const now = new Date();
  const daysOld = Math.floor((now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24));
  priority += Math.min(10, daysOld);

  return priority;
}

/**
 * 获取所有超时节点
 */
export function getOverdueNodes(requests: SignRequest[]): SignNode[] {
  const overdueNodes: SignNode[] = [];

  for (const request of requests) {
    for (const node of request.nodes) {
      if (calculateNodeOverdue(node)) {
        overdueNodes.push(node);
      }
    }
  }

  return overdueNodes;
}

/**
 * 获取下一个待处理节点
 */
export function getNextPendingNode(request: SignRequest): SignNode | null {
  for (const node of request.nodes) {
    if (node.status === NodeStatus.Waiting || node.status === NodeStatus.Active) {
      return node;
    }
  }
  return null;
}

/**
 * 获取卡住的会签申请（会签卡住超过阈值）
 */
export function getStuckRequests(requests: SignRequest[]): SignRequest[] {
  const stuckRequests: SignRequest[] = [];

  for (const request of requests) {
    if (request.status === SignStatus.Completed || request.status === SignStatus.Cancelled) {
      continue;
    }

    // 找到当前节点
    const currentNode = getNextPendingNode(request);
    if (!currentNode) {
      continue;
    }

    // 检查停留时间是否超过阈值
    const waitingTime = calculateNodeWaitingTime(currentNode);
    if (waitingTime > STUCK_THRESHOLD_MINUTES) {
      stuckRequests.push(request);
    }
  }

  return stuckRequests;
}

/**
 * 获取会签卡住原因分析
 */
export function getStuckReason(request: SignRequest): string {
  const currentNode = getNextPendingNode(request);
  if (!currentNode) {
    if (request.status === SignStatus.Completed) {
      return '会签已完成';
    }
    if (request.status === SignStatus.Cancelled) {
      return '会签已取消';
    }
    return '无法确定卡住原因';
  }

  const overdueLevel = calculateOverdueLevel(currentNode);
  const waitingTime = calculateNodeWaitingTime(currentNode);
  const overdueMinutes = waitingTime - currentNode.expectedDuration;

  if (overdueLevel === 'critical') {
    return `节点「${currentNode.name}」已超时 ${Math.floor(overdueMinutes / 60)} 小时，状态：${currentNode.status}，负责人：${currentNode.assignee}`;
  }

  if (overdueLevel === 'warning') {
    return `节点「${currentNode.name}」等待时间较长（${Math.floor(waitingTime / 60)} 小时），建议催办`;
  }

  return `当前节点「${currentNode.name}」等待中，负责人：${currentNode.assignee}`;
}

/**
 * 推荐下一步操作
 */
export function getNextAction(request: SignRequest): string {
  const currentNode = getNextPendingNode(request);

  if (!currentNode) {
    return '会签流程已结束';
  }

  const overdueLevel = calculateOverdueLevel(currentNode);
  const priority = calculateReminderPriority(request, currentNode);

  if (priority >= 30 || overdueLevel === 'critical') {
    return `紧急催办节点「${currentNode.name}」（${currentNode.assignee}，${currentNode.department}）`;
  }

  if (priority >= 15 || overdueLevel === 'warning') {
    return `催办节点「${currentNode.name}」（${currentNode.assignee}）`;
  }

  return `提醒节点「${currentNode.name}」负责人 ${currentNode.assignee} 及时处理`;
}

/**
 * 节点时间线信息
 */
export interface NodeTimelineEntry {
  node: SignNode;
  waitingTime: number;
  isOverdue: boolean;
  overdueLevel: 'none' | 'warning' | 'critical';
}

/**
 * 获取节点时间线
 */
export function getNodeTimeline(request: SignRequest): NodeTimelineEntry[] {
  return request.nodes.map(node => ({
    node,
    waitingTime: calculateNodeWaitingTime(node),
    isOverdue: calculateNodeOverdue(node),
    overdueLevel: calculateOverdueLevel(node),
  }));
}

/**
 * 检测并发送超时节点事件
 * 当检测到新的超时节点时，触发事件
 */
export function detectAndEmitOverdueNodes(requests: SignRequest[]): SignNode[] {
  const previousOverdueNodes = new Set<string>();
  const currentOverdueNodes = getOverdueNodes(requests);

  // 记录当前的超时节点 ID
  for (const node of currentOverdueNodes) {
    previousOverdueNodes.add(node.id);
  }

  // 发射事件（让监听器自行处理差异检测）
  if (currentOverdueNodes.length > 0) {
    for (const request of requests) {
      for (const node of request.nodes) {
        if (calculateNodeOverdue(node)) {
          globalEventEmitter.emit(EngineEvent.OverdueNodeDetected, {
            type: EngineEvent.OverdueNodeDetected,
            request,
            node,
          });
        }
      }
    }
  }

  return currentOverdueNodes;
}

/**
 * 计算申请状态并检测是否变更，发射事件
 */
export function calculateAndEmitRequestStatus(
  request: SignRequest,
  previousStatus?: SignStatus
): SignStatus {
  const newStatus = calculateRequestStatus(request);

  // 如果状态发生变化，发射事件
  if (previousStatus && previousStatus !== newStatus) {
    globalEventEmitter.emit(EngineEvent.SignRequestUpdated, {
      type: EngineEvent.SignRequestUpdated,
      request,
      previousStatus,
    });
  }

  return newStatus;
}

/**
 * 发射节点状态变更事件
 */
export function emitNodeStatusChange(
  requestId: string,
  node: SignNode,
  previousStatus: string
): void {
  globalEventEmitter.emit(EngineEvent.NodeStatusChanged, {
    type: EngineEvent.NodeStatusChanged,
    requestId,
    node,
    previousStatus,
  });
}
