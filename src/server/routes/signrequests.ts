import { Router, Request, Response } from 'express';
import { StorageService } from '../storage';
import {
  getOverdueNodes,
  getNextPendingNode,
  calculateNodeWaitingTime,
  calculateOverdueLevel,
  calculateRequestStatus,
  getStuckReason,
  getNextAction,
  getNodeTimeline,
  calculateReminderPriority,
} from '../engine';
import { SignStatus, SignRequestQuery, PaginatedResponse, SignNode } from '../../shared/types';
import { getWebSocketServer } from '../websocket';

const router = Router();
const storage = new StorageService();

/**
 * GET /api/signrequests - 获取会签列表
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const query = req.query as unknown as SignRequestQuery;

    // 加载所有会签申请
    const allRequests = await storage.loadSignRequests();

    // 过滤
    let filtered = allRequests;

    if (query.status) {
      filtered = filtered.filter(r => r.status === query.status);
    }

    if (query.department) {
      filtered = filtered.filter(r => r.department === query.department);
    }

    // 计算扩展信息（等待时间、超时等级）
    const enriched = filtered.map(request => {
      const stuckNodes = getOverdueNodes([request]).filter(n => n.id.includes(request.id));
      const nextNode = getNextPendingNode(request);
      const waitingTime = nextNode
        ? calculateNodeWaitingTime(nextNode)
        : request.nodes.reduce((sum, n) => sum + (n.actualDuration || 0), 0);
      const overdueLevel = stuckNodes.length > 0
        ? calculateOverdueLevel(stuckNodes[0])
        : 'none';

      return {
        ...request,
        waitingTime,
        overdueLevel,
        nextPendingNode: nextNode ? {
          id: nextNode.id,
          name: nextNode.name,
          assignee: nextNode.assignee,
          status: nextNode.status,
        } : null,
      };
    });

    // 排序
    const sortBy = query.sortBy || 'createdAt';
    const sortOrder = query.sortOrder || 'desc';

    enriched.sort((a, b) => {
      let aVal: number | string;
      let bVal: number | string;

      switch (sortBy) {
        case 'waitingTime':
          aVal = (a as any).waitingTime || 0;
          bVal = (b as any).waitingTime || 0;
          break;
        case 'overdueLevel':
          const levelMap: Record<string, number> = { none: 0, warning: 1, critical: 2 };
          aVal = levelMap[(a as any).overdueLevel || 'none'];
          bVal = levelMap[(b as any).overdueLevel || 'none'];
          break;
        case 'updatedAt':
          aVal = new Date(a.updatedAt).getTime();
          bVal = new Date(b.updatedAt).getTime();
          break;
        case 'createdAt':
        default:
          aVal = new Date(a.createdAt).getTime();
          bVal = new Date(b.createdAt).getTime();
          break;
      }

      if (sortOrder === 'asc') {
        return aVal > bVal ? 1 : -1;
      } else {
        return aVal < bVal ? 1 : -1;
      }
    });

    // 分页
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const total = enriched.length;
    const totalPages = Math.ceil(total / pageSize);
    const start = (page - 1) * pageSize;
    const pagedData = enriched.slice(start, start + pageSize);

    const response: PaginatedResponse<any> = {
      data: pagedData,
      total,
      page,
      pageSize,
      totalPages,
    };

    res.json(response);
  } catch (error) {
    console.error('Error fetching sign requests:', error);
    res.status(500).json({ error: 'Failed to fetch sign requests' });
  }
});

/**
 * PATCH /api/signrequests/:id/nodes/:nodeId - 更新节点状态
 * 请求体: { status: NodeStatus, completedAt?: string, comment?: string }
 */
router.patch('/:id/nodes/:nodeId', async (req: Request, res: Response) => {
  try {
    const requestId = req.params.id as string;
    const nodeId = req.params.nodeId as string;
    const { status, completedAt, comment } = req.body;

    // 验证请求参数
    if (!status) {
      res.status(400).json({
        error: '参数错误',
        message: 'status 是必填参数',
      });
      return;
    }

    // 验证节点状态值
    const validStatuses = ['waiting', 'active', 'completed', 'skipped', 'overdue'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({
        error: '参数错误',
        message: `status 必须是以下值之一: ${validStatuses.join(', ')}`,
      });
      return;
    }

    // 验证会签申请存在
    const signRequest = storage.getRequestById(requestId);
    if (!signRequest) {
      res.status(404).json({
        error: '未找到',
        message: `会签申请 ${requestId} 不存在`,
      });
      return;
    }

    // 验证节点存在
    const nodeIndex = signRequest.nodes.findIndex(n => n.id === nodeId);
    if (nodeIndex === -1) {
      res.status(404).json({
        error: '未找到',
        message: `节点 ${nodeId} 不存在`,
      });
      return;
    }

    const node = signRequest.nodes[nodeIndex];
    const previousStatus = node.status;

    // 验证状态转换合法性
    const transitionError = validateStatusTransition(previousStatus, status);
    if (transitionError) {
      res.status(400).json({
        error: '状态转换错误',
        message: transitionError,
      });
      return;
    }

    // 如果是完成操作，设置完成时间
    const finalCompletedAt = status === 'completed' ? (completedAt || new Date().toISOString()) : undefined;

    // 更新节点状态
    const updatedNode = storage.updateNodeStatus(
      requestId,
      nodeId,
      status as any,
      finalCompletedAt
    );

    if (!updatedNode) {
      res.status(500).json({
        error: '服务器错误',
        message: '更新节点状态失败',
      });
      return;
    }

    // 如果有备注，更新备注
    if (comment) {
      updatedNode.comment = comment;
      // 保存更新后的备注
      const req = storage.getRequestById(requestId);
      if (req) {
        const idx = req.nodes.findIndex(n => n.id === nodeId);
        if (idx !== -1) {
          req.nodes[idx].comment = comment;
          const allRequests = storage.loadSignRequests();
          const reqIdx = allRequests.findIndex(r => r.id === requestId);
          if (reqIdx !== -1) {
            allRequests[reqIdx] = req;
            storage.saveSignRequests(allRequests);
          }
        }
      }
    }

    // 自动更新申请状态（如果所有节点都完成）
    updateRequestStatusIfComplete(requestId);

    // 触发 WebSocket 广播
    const wsServer = getWebSocketServer();
    wsServer.broadcastNodeStatusChange(requestId, updatedNode, previousStatus);

    // 返回更新后的节点
    res.json(returnUpdatedNode(updatedNode, signRequest));
  } catch (error) {
    console.error('Error updating node status:', error);
    res.status(500).json({
      error: '服务器错误',
      message: '更新节点状态失败',
    });
  }
});

/**
 * 验证状态转换是否合法
 */
function validateStatusTransition(
  fromStatus: string,
  toStatus: string
): string | null {
  // 定义合法的状态转换
  const allowedTransitions: Record<string, string[]> = {
    waiting: ['active', 'skipped'],
    active: ['completed', 'skipped', 'overdue'],
    overdue: ['active', 'completed', 'skipped'],
    completed: [], // 已完成状态是终态
    skipped: [], // 已跳过状态是终态
  };

  const allowed = allowedTransitions[fromStatus] || [];

  if (!allowed.includes(toStatus)) {
    return `节点状态不能从「${fromStatus}」转换为「${toStatus}」`;
  }

  return null;
}

/**
 * 自动更新申请状态（如果所有节点都完成）
 */
function updateRequestStatusIfComplete(requestId: string): void {
  const request = storage.getRequestById(requestId);
  if (!request) return;

  // 计算新状态
  const newStatus = calculateRequestStatus(request);

  // 如果状态发生变化，触发更新
  if (request.status !== newStatus) {
    request.status = newStatus;
    const allRequests = storage.loadSignRequests();
    const idx = allRequests.findIndex(r => r.id === requestId);
    if (idx !== -1) {
      allRequests[idx] = request;
      storage.saveSignRequests(allRequests);
    }
  }
}

/**
 * 返回更新后的节点信息
 */
function returnUpdatedNode(
  node: SignNode,
  request?: ReturnType<typeof storage.getRequestById>
): any {
  const result: any = {
    id: node.id,
    name: node.name,
    type: node.type,
    typeName: node.typeName,
    assignee: node.assignee,
    department: node.department,
    status: node.status,
    enteredAt: node.enteredAt,
    completedAt: node.completedAt,
    expectedDuration: node.expectedDuration,
    actualDuration: node.actualDuration,
    comment: node.comment,
  };

  // 如果提供了 request，补充更多上下文
  if (request) {
    const timeline = getNodeTimeline(request);
    const nodeTimeline = timeline.find(t => t.node.id === node.id);

    if (nodeTimeline) {
      result.waitingTime = nodeTimeline.waitingTime;
      result.isOverdue = nodeTimeline.isOverdue;
      result.overdueLevel = nodeTimeline.overdueLevel;
    }

    // 计算当前进度
    result.progress = {
      total: request.nodes.length,
      completed: request.nodes.filter(n => n.status === 'completed').length,
      percentage: Math.round(
        (request.nodes.filter(n => n.status === 'completed').length / request.nodes.length) * 100
      ),
    };
  }

  return result;
}

/**
 * GET /api/signrequests/:id - 获取会签详情
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    // 根据 ID 获取会签申请
    const request = storage.getRequestById(id);

    if (!request) {
      res.status(404).json({ error: '会签申请不存在' });
      return;
    }

    // 获取下一个待处理节点
    const nextNode = getNextPendingNode(request);

    // 计算等待时间
    const waitingTime = nextNode
      ? calculateNodeWaitingTime(nextNode)
      : 0;

    // 计算超时等级
    const overdueLevel = nextNode
      ? calculateOverdueLevel(nextNode)
      : 'none';

    // 获取节点时间线
    const timeline = getNodeTimeline(request);

    // 获取卡住原因
    const stuckReason = getStuckReason(request);

    // 获取下一步操作建议
    const nextAction = getNextAction(request);

    // 获取超时节点列表
    const overdueNodesList = getOverdueNodes([request]);

    // 计算催办优先级
    const reminderPriority = nextNode
      ? calculateReminderPriority(request, nextNode)
      : 0;

    // 组装完整详情
    const details = {
      ...request,
      waitingTime,
      overdueLevel,
      nextPendingNode: nextNode
        ? {
            id: nextNode.id,
            name: nextNode.name,
            type: nextNode.type,
            typeName: nextNode.typeName,
            assignee: nextNode.assignee,
            department: nextNode.department,
            status: nextNode.status,
            enteredAt: nextNode.enteredAt,
            expectedDuration: nextNode.expectedDuration,
          }
        : null,
      timeline: timeline.map(entry => ({
        node: {
          id: entry.node.id,
          name: entry.node.name,
          type: entry.node.type,
          typeName: entry.node.typeName,
          assignee: entry.node.assignee,
          department: entry.node.department,
          status: entry.node.status,
          enteredAt: entry.node.enteredAt,
          completedAt: entry.node.completedAt,
          expectedDuration: entry.node.expectedDuration,
          actualDuration: entry.node.actualDuration,
          comment: entry.node.comment,
        },
        waitingTime: entry.waitingTime,
        isOverdue: entry.isOverdue,
        overdueLevel: entry.overdueLevel,
      })),
      stuckReason,
      nextAction,
      overdueNodes: overdueNodesList.map(n => ({
        id: n.id,
        name: n.name,
        assignee: n.assignee,
        department: n.department,
      })),
      reminderPriority,
      // 进度计算
      progress: {
        total: request.nodes.length,
        completed: request.nodes.filter(n => n.status === 'completed').length,
        percentage: Math.round(
          (request.nodes.filter(n => n.status === 'completed').length / request.nodes.length) * 100
        ),
      },
    };

    res.json(details);
  } catch (error) {
    console.error('Error fetching sign request details:', error);
    res.status(500).json({ error: '获取会签详情失败' });
  }
});

export default router;