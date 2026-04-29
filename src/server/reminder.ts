/**
 * 催办文案生成器
 * 生成「催办提醒条」内容，可用于打印或 Webhook 推送
 */

import { SignRequest, SignNode, ReminderTemplate, NodeStatus } from '../shared/types.js';
import { calculateNodeWaitingTime, calculateOverdueLevel } from './engine.js';

const OVERDUE_WARNING_MINUTES = parseInt(process.env.OVERDUE_WARNING_MINUTES || '1440', 10);
const OVERDUE_CRITICAL_MINUTES = parseInt(process.env.OVERDUE_CRITICAL_MINUTES || '4320', 10);

/**
 * 将分钟数转化为易读的时间字符串
 */
export function formatWaitingTime(minutes: number): string {
  if (minutes < 0) {
    return '0分钟';
  }

  if (minutes < 60) {
    return `${minutes}分钟`;
  }

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours < 24) {
    if (remainingMinutes === 0) {
      return `${hours}小时`;
    }
    return `${hours}小时${remainingMinutes}分钟`;
  }

  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;

  if (days > 0 && remainingHours === 0 && remainingMinutes === 0) {
    return `${days}天`;
  }
  if (remainingHours === 0) {
    return `${days}天${remainingMinutes}分钟`;
  }
  if (remainingMinutes === 0) {
    return `${days}天${remainingHours}小时`;
  }
  return `${days}天${remainingHours}小时${remainingMinutes}分钟`;
}

/**
 * 格式化超时信息
 */
export function formatOverdueInfo(node: SignNode): string {
  if (node.status === NodeStatus.Completed || node.status === NodeStatus.Skipped) {
    return '已完成';
  }

  const waitingTime = calculateNodeWaitingTime(node);
  const overdueMinutes = waitingTime - node.expectedDuration;

  if (overdueMinutes <= 0) {
    return '尚在时限内';
  }

  const overdueLevel = calculateOverdueLevel(node);
  const overdueText = formatWaitingTime(overdueMinutes);

  if (overdueLevel === 'critical') {
    return `已超时【紧急】${overdueText}`;
  }

  if (overdueLevel === 'warning') {
    return `已超时${overdueText}`;
  }

  return overdueText;
}

/**
 * 生成普通催办提醒文本
 */
export function generateReminderText(request: SignRequest, node: SignNode): string {
  const waitingTime = calculateNodeWaitingTime(node);
  const waitingTimeText = formatWaitingTime(waitingTime);
  const overdueInfo = formatOverdueInfo(node);

  const lines = [
    `【催办提醒】`,
    ``,
    `会签申请：${request.title}`,
    `申请人：${request.applicant}（${request.department}）`,
    `申请时间：${request.createdAt}`,
    ``,
    `当前节点：${node.name}`,
    `负责人：${node.assignee}（${node.department}）`,
    `节点状态：${node.status}`,
    `停留时间：${waitingTimeText}`,
    `超时情况：${overdueInfo}`,
    ``,
  ];

  // 添加卡住原因分析
  if (node.status === NodeStatus.Waiting || node.status === NodeStatus.Active) {
    if (calculateOverdueLevel(node) !== 'none') {
      lines.push(`【温馨提示】该节点已超时，为避免影响整体会签进度，请及时处理。`);
    } else {
      lines.push(`【温馨提示】该节点已等待较长时间，为保障会签效率，请尽快处理。`);
    }
  }

  lines.push('');
  lines.push(`─────────────────────────────────`);
  lines.push(`如已处理，请忽略此提醒。`);
  lines.push(`可通过系统查看详情或一键催办。`);

  return lines.join('\n');
}

/**
 * 生成紧急催办提醒文本
 */
export function generateUrgentReminderText(request: SignRequest, node: SignNode): string {
  const waitingTime = calculateNodeWaitingTime(node);
  const waitingTimeText = formatWaitingTime(waitingTime);
  const overdueInfo = formatOverdueInfo(node);

  const lines = [
    `╔══════════════════════════════════════╗`,
    `║       【紧急催办】 会签申请           ║`,
    `╚══════════════════════════════════════╝`,
    ``,
    `会签申请：${request.title}`,
    `申请人：${request.applicant}（${request.department}）`,
    `申请时间：${request.createdAt}`,
    `紧急程度：${request.priority === 'urgent' ? '紧急' : request.priority === 'high' ? '高' : '普通'}`,
    ``,
    `┌─────────────────────────────────────┐`,
    `│ 当前节点：${node.name.padEnd(20)} │`,
    `│ 负责人：${node.assignee.padEnd(20)} │`,
    `│ 部  门：${node.department.padEnd(20)} │`,
    `│ 停留时间：${waitingTimeText.padEnd(20)} │`,
    `│ 超时情况：${overdueInfo.padEnd(20)} │`,
    `└─────────────────────────────────────┘`,
    ``,
  ];

  const overdueLevel = calculateOverdueLevel(node);
  if (overdueLevel === 'critical') {
    lines.push(`【严重超时】该节点已严重超时（超过${formatWaitingTime(OVERDUE_CRITICAL_MINUTES)}），`);
    lines.push(`请立即处理，否则将影响后续审批流程！`);
  } else if (overdueLevel === 'warning') {
    lines.push(`【超时提醒】该节点已超时（超过${formatWaitingTime(OVERDUE_WARNING_MINUTES)}），`);
    lines.push(`请尽快处理！`);
  } else {
    lines.push(`【重要提醒】该节点停留时间较长，请尽快处理！`);
  }

  lines.push('');
  lines.push(`─────────────────────────────────`);
  lines.push(`请及时处理，或联系相关负责人。`);
  lines.push(`如有疑问请咨询医务科/医保办。`);

  return lines.join('\n');
}

/**
 * 构建催办卡片（结构化数据）
 */
export function buildReminderCard(request: SignRequest, node: SignNode): ReminderTemplate {
  const waitingTime = calculateNodeWaitingTime(node);
  const overdueLevel = calculateOverdueLevel(node);

  let suggestedAction = '';
  if (node.status === NodeStatus.Completed) {
    suggestedAction = '该节点已完成，无需催办';
  } else if (node.status === NodeStatus.Skipped) {
    suggestedAction = '该节点已跳过';
  } else if (overdueLevel === 'critical') {
    suggestedAction = `紧急催办：${node.name}已严重超时，请立即处理`;
  } else if (overdueLevel === 'warning') {
    suggestedAction = `催办提醒：${node.name}已超时，请尽快处理`;
  } else {
    suggestedAction = `提醒：${node.name}等待中，请关注处理进度`;
  }

  return {
    title: overdueLevel === 'critical' ? '紧急催办提醒' : '催办提醒',
    requestTitle: request.title,
    nodeName: node.name,
    assignee: node.assignee,
    department: node.department,
    waitingTime: formatWaitingTime(waitingTime),
    overdueLevel,
    priority: request.priority,
    requestUrl: `/signrequests/${request.id}`,
    suggestedAction,
  };
}

/**
 * 获取节点状态的中文描述
 */
export function getNodeStatusText(status: NodeStatus): string {
  const statusMap: Record<NodeStatus, string> = {
    [NodeStatus.Waiting]: '等待中',
    [NodeStatus.Active]: '处理中',
    [NodeStatus.Completed]: '已完成',
    [NodeStatus.Skipped]: '已跳过',
    [NodeStatus.Overdue]: '已超时',
  };
  return statusMap[status] || status;
}

/**
 * 获取紧急程度的中文描述
 */
export function getPriorityText(priority: 'low' | 'normal' | 'high' | 'urgent'): string {
  const priorityMap = {
    low: '低',
    normal: '普通',
    high: '高',
    urgent: '紧急',
  };
  return priorityMap[priority] || priority;
}
