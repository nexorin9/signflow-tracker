import { Router, Request, Response } from 'express';
import { StorageService } from '../storage';
import {
  SignRequest,
  SignStatus,
  NodeStatus,
  SignStatsSummary,
  ActivityRecord,
} from '../../shared/types';
import {
  calculateNodeWaitingTime,
  calculateOverdueLevel,
  getStuckRequests,
  getOverdueNodes,
  getNodeTimeline,
} from '../engine';

const router = Router();
const storage = new StorageService();

/**
 * GET /api/stats/summary - 获取会签统计摘要
 */
router.get('/summary', async (req: Request, res: Response) => {
  try {
    // 加载所有会签申请
    const allRequests = await storage.loadSignRequests();

    // 计算各项统计
    const statusDistribution = getStatusDistribution(allRequests);
    const departmentStats = getDepartmentStats(allRequests);
    const overdueNodeCount = getOverdueNodes(allRequests).length;
    const overdueRate = getOverdueRate(allRequests);
    const averageProcessingTime = getAverageProcessingTime(allRequests);
    const topStuckRequests = getTopStuckRequests(allRequests);
    const recentActivity = getRecentActivity(allRequests);

    const summary: SignStatsSummary = {
      totalCount: allRequests.length,
      statusDistribution,
      overdueNodeCount,
      overdueRate,
      averageProcessingTime,
      departmentStats,
      topStuckRequests,
      recentActivity,
    };

    res.json(summary);
  } catch (error) {
    console.error('Error fetching stats summary:', error);
    res.status(500).json({ error: '获取统计摘要失败' });
  }
});

/**
 * 计算各状态数量分布
 */
function getStatusDistribution(requests: SignRequest[]): Record<SignStatus, number> {
  const distribution: Record<SignStatus, number> = {
    [SignStatus.Pending]: 0,
    [SignStatus.InProgress]: 0,
    [SignStatus.Completed]: 0,
    [SignStatus.Cancelled]: 0,
  };

  for (const request of requests) {
    if (distribution[request.status] !== undefined) {
      distribution[request.status]++;
    }
  }

  return distribution;
}

/**
 * 计算各部门会签数量
 */
function getDepartmentStats(requests: SignRequest[]): Record<string, number> {
  const stats: Record<string, number> = {};

  for (const request of requests) {
    const dept = request.department;
    stats[dept] = (stats[dept] || 0) + 1;
  }

  return stats;
}

/**
 * 计算超时率（有声节点的申请中，有超时节点的占比）
 */
function getOverdueRate(requests: SignRequest[]): number {
  // 过滤掉已取消的申请
  const activeRequests = requests.filter(
    r => r.status !== SignStatus.Cancelled && r.status !== SignStatus.Completed
  );

  if (activeRequests.length === 0) {
    return 0;
  }

  // 统计有超时节点的申请数
  let overdueCount = 0;
  for (const request of activeRequests) {
    const overdueNodes = getOverdueNodes([request]);
    if (overdueNodes.length > 0) {
      overdueCount++;
    }
  }

  return Math.round((overdueCount / activeRequests.length) * 100) / 100;
}

/**
 * 计算平均处理时间（已完成申请的平均完成时间）
 */
function getAverageProcessingTime(requests: SignRequest[]): number {
  // 只计算已完成的申请
  const completedRequests = requests.filter(r => r.status === SignStatus.Completed);

  if (completedRequests.length === 0) {
    return 0;
  }

  let totalProcessingTime = 0;
  let validCount = 0;

  for (const request of completedRequests) {
    // 计算所有节点的处理时间
    for (const node of request.nodes) {
      if (node.completedAt && node.enteredAt) {
        const enteredAt = new Date(node.enteredAt).getTime();
        const completedAt = new Date(node.completedAt).getTime();
        const processingTime = (completedAt - enteredAt) / (1000 * 60); // 转换为分钟
        totalProcessingTime += processingTime;
        validCount++;
      }
    }
  }

  if (validCount === 0) {
    return 0;
  }

  return Math.round(totalProcessingTime / validCount);
}

/**
 * 获取卡住最久的申请（最多返回5条）
 */
function getTopStuckRequests(requests: SignRequest[]): SignRequest[] {
  const stuckRequests = getStuckRequests(requests);

  // 计算每条申请的卡住时间
  const stuckWithWaitTime = stuckRequests.map(request => {
    let maxWaitTime = 0;
    let currentNode = null;

    // 找到当前节点及其等待时间
    for (const node of request.nodes) {
      if (node.status === NodeStatus.Waiting || node.status === NodeStatus.Active) {
        const waitTime = calculateNodeWaitingTime(node);
        if (waitTime > maxWaitTime) {
          maxWaitTime = waitTime;
          currentNode = node;
        }
      }
    }

    return {
      request,
      maxWaitTime,
      currentNode,
    };
  });

  // 按卡住时间降序排序
  stuckWithWaitTime.sort((a, b) => b.maxWaitTime - a.maxWaitTime);

  // 返回最多5条
  return stuckWithWaitTime.slice(0, 5).map(item => item.request);
}

/**
 * 获取最近活动（最多返回20条）
 */
function getRecentActivity(requests: SignRequest[]): ActivityRecord[] {
  const activities: ActivityRecord[] = [];

  for (const request of requests) {
    // 创建活动
    activities.push({
      id: `activity_${request.id}_create`,
      type: 'create',
      requestId: request.id,
      description: `创建会签申请：${request.title}`,
      createdAt: request.createdAt,
    });

    // 节点完成活动
    for (const node of request.nodes) {
      if (node.completedAt) {
        activities.push({
          id: `activity_${node.id}_complete`,
          type: 'node_complete',
          requestId: request.id,
          nodeId: node.id,
          description: `${node.name} 已完成（${node.assignee}）`,
          createdAt: node.completedAt,
        });
      }
    }

    // 状态变更活动
    if (request.status === SignStatus.Completed) {
      activities.push({
        id: `activity_${request.id}_completed`,
        type: 'status_change',
        requestId: request.id,
        description: `会签申请已完成：${request.title}`,
        createdAt: request.updatedAt,
      });
    } else if (request.status === SignStatus.Cancelled) {
      activities.push({
        id: `activity_${request.id}_cancelled`,
        type: 'status_change',
        requestId: request.id,
        description: `会签申请已取消：${request.title}`,
        createdAt: request.updatedAt,
      });
    }
  }

  // 按时间降序排序
  activities.sort((a, b) => {
    const dateA = new Date(a.createdAt).getTime();
    const dateB = new Date(b.createdAt).getTime();
    return dateB - dateA;
  });

  // 返回最多20条
  return activities.slice(0, 20);
}

export default router;
