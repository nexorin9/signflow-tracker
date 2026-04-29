import { Router, Request, Response } from 'express';
import { StorageService } from '../storage';
import {
  getOverdueNodes,
  calculateNodeWaitingTime,
  calculateOverdueLevel,
  calculateReminderPriority,
} from '../engine';
import { SignNode, OverdueNodeDetail } from '../../shared/types';

const router = Router();
const storage = new StorageService();

/**
 * GET /api/nodes/overdue - 获取超时节点列表
 */
router.get('/overdue', async (req: Request, res: Response) => {
  try {
    // 加载所有会签申请
    const allRequests = await storage.loadSignRequests();

    // 获取所有超时节点
    const overdueNodes = getOverdueNodes(allRequests);

    // 补充申请信息
    const enrichedNodes: OverdueNodeDetail[] = [];
    for (const node of overdueNodes) {
      // 找到该节点所属的申请
      const request = allRequests.find(r => r.nodes.some(n => n.id === node.id));
      if (!request) continue;

      // 计算超时分钟数
      const waitingTime = calculateNodeWaitingTime(node);
      const overdueMinutes = waitingTime - node.expectedDuration;

      // 计算超时等级
      const overdueLevel = calculateOverdueLevel(node);

      // 建议催办次数（基于超时严重程度）
      const suggestedReminders = overdueLevel === 'critical' ? 3 : overdueLevel === 'warning' ? 2 : 1;

      enrichedNodes.push({
        node,
        request,
        overdueMinutes,
        overdueLevel,
        suggestedReminders,
      });
    }

    // 按超时等级排序（critical > warning > none）
    const levelMap: Record<string, number> = { critical: 2, warning: 1, none: 0 };
    enrichedNodes.sort((a, b) => {
      const levelDiff = levelMap[b.overdueLevel] - levelMap[a.overdueLevel];
      if (levelDiff !== 0) return levelDiff;
      // 同等级按超时分钟数降序
      return b.overdueMinutes - a.overdueMinutes;
    });

    // 返回统计信息和节点列表
    const stats = getOverdueStats(enrichedNodes);

    res.json({
      nodes: enrichedNodes,
      stats,
    });
  } catch (error) {
    console.error('Error fetching overdue nodes:', error);
    res.status(500).json({ error: '获取超时节点列表失败' });
  }
});

/**
 * 获取超时节点统计信息
 */
function getOverdueStats(nodes: OverdueNodeDetail[]): {
  total: number;
  byLevel: Record<string, number>;
  byDepartment: Record<string, number>;
  averageOverdueMinutes: number;
  longestOverdue: OverdueNodeDetail | null;
} {
  const total = nodes.length;

  // 按等级统计
  const byLevel: Record<string, number> = {
    critical: 0,
    warning: 0,
    none: 0,
  };

  // 按部门统计
  const byDepartment: Record<string, number> = {};

  let totalMinutes = 0;
  let longestOverdue: OverdueNodeDetail | null = null;

  for (const node of nodes) {
    byLevel[node.overdueLevel] = (byLevel[node.overdueLevel] || 0) + 1;
    byDepartment[node.node.department] = (byDepartment[node.node.department] || 0) + 1;
    totalMinutes += node.overdueMinutes;

    if (!longestOverdue || node.overdueMinutes > longestOverdue.overdueMinutes) {
      longestOverdue = node;
    }
  }

  return {
    total,
    byLevel,
    byDepartment,
    averageOverdueMinutes: total > 0 ? Math.round(totalMinutes / total) : 0,
    longestOverdue,
  };
}

export default router;