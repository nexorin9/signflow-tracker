/**
 * 催办文案生成器单元测试
 */

import {
  formatWaitingTime,
  formatOverdueInfo,
  generateReminderText,
  generateUrgentReminderText,
  buildReminderCard,
  getNodeStatusText,
  getPriorityText,
} from '../reminder.js';
import { SignRequest, SignNode, NodeStatus, SignStatus } from '../../shared/types.js';

// Mock the environment variables for consistent testing
process.env.OVERDUE_WARNING_MINUTES = '1440';
process.env.OVERDUE_CRITICAL_MINUTES = '4320';

// Helper function to create a mock SignNode
function createMockNode(overrides: Partial<SignNode> = {}): SignNode {
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);

  return {
    id: 'node-1',
    name: '科室主任签字',
    type: 'department_head',
    typeName: '科室主任',
    assignee: '张主任',
    department: '医务科',
    status: NodeStatus.Waiting,
    enteredAt: twoDaysAgo.toISOString(),
    expectedDuration: 1440, // 24 hours in minutes
    ...overrides,
  };
}

// Helper function to create a mock SignRequest
function createMockRequest(overrides: Partial<SignRequest> = {}): SignRequest {
  const now = new Date();
  const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);

  return {
    id: 'request-1',
    title: '关于开展新项目审批的会签申请',
    applicant: '李医生',
    department: '内科',
    createdAt: twoDaysAgo.toISOString(),
    updatedAt: now.toISOString(),
    nodes: [createMockNode()],
    status: SignStatus.InProgress,
    priority: 'normal',
    summary: '申请开展新项目',
    ...overrides,
  };
}

describe('formatWaitingTime', () => {
  test('负数分钟返回0分钟', () => {
    expect(formatWaitingTime(-10)).toBe('0分钟');
  });

  test('0分钟返回0分钟', () => {
    expect(formatWaitingTime(0)).toBe('0分钟');
  });

  test('小于60分钟返回分钟数', () => {
    expect(formatWaitingTime(30)).toBe('30分钟');
    expect(formatWaitingTime(1)).toBe('1分钟');
    expect(formatWaitingTime(59)).toBe('59分钟');
  });

  test('刚好60分钟返回1小时', () => {
    expect(formatWaitingTime(60)).toBe('1小时');
  });

  test('超过60分钟但少于24小时，无剩余分钟', () => {
    expect(formatWaitingTime(120)).toBe('2小时');
    expect(formatWaitingTime(180)).toBe('3小时');
  });

  test('超过60分钟但少于24小时，有剩余分钟', () => {
    expect(formatWaitingTime(90)).toBe('1小时30分钟');
    expect(formatWaitingTime(150)).toBe('2小时30分钟');
  });

  test('刚好24小时返回1天', () => {
    expect(formatWaitingTime(1440)).toBe('1天');
  });

  test('超过24小时，无剩余小时和分钟', () => {
    expect(formatWaitingTime(2880)).toBe('2天');
  });

  test('超过24小时，有剩余小时，无剩余分钟', () => {
    expect(formatWaitingTime(2940)).toBe('2天1小时');
  });

  test('超过24小时，无剩余小时，有剩余分钟', () => {
    expect(formatWaitingTime(1450)).toBe('1天10分钟');
  });

  test('超过24小时，有剩余小时和分钟', () => {
    // 1530分钟 = 25小时30分钟 = 1天1小时30分钟
    expect(formatWaitingTime(1530)).toBe('1天1小时30分钟');
  });
});

describe('formatOverdueInfo', () => {
  test('已完成节点返回已完成', () => {
    const node = createMockNode({ status: NodeStatus.Completed });
    expect(formatOverdueInfo(node)).toBe('已完成');
  });

  test('已跳过节点返回已完成', () => {
    const node = createMockNode({ status: NodeStatus.Skipped });
    expect(formatOverdueInfo(node)).toBe('已完成');
  });

  test('处理中节点在时限内返回尚在时限内', () => {
    const now = new Date();
    const justEntered = new Date(now.getTime() - 30 * 60 * 1000); // 30 minutes ago
    const node = createMockNode({
      status: NodeStatus.Active,
      enteredAt: justEntered.toISOString(),
      expectedDuration: 1440, // 24 hours
    });
    expect(formatOverdueInfo(node)).toBe('尚在时限内');
  });
});

describe('generateReminderText', () => {
  test('生成普通催办文本包含必要信息', () => {
    const request = createMockRequest();
    const node = request.nodes[0];
    const text = generateReminderText(request, node);

    expect(text).toContain('【催办提醒】');
    expect(text).toContain(request.title);
    expect(text).toContain(request.applicant);
    expect(text).toContain(request.department);
    expect(text).toContain(node.name);
    expect(text).toContain(node.assignee);
    expect(text).toContain(node.department);
  });

  test('生成普通催办文本包含温馨提示', () => {
    const now = new Date();
    const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
    const request = createMockRequest();
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: threeDaysAgo.toISOString(),
      expectedDuration: 1440,
    });

    const text = generateReminderText(request, node);

    expect(text).toContain('【温馨提示】');
  });

  test('已完成节点不包含超时提示', () => {
    const request = createMockRequest();
    const node = createMockNode({ status: NodeStatus.Completed });
    const text = generateReminderText(request, node);

    expect(text).not.toContain('【温馨提示】该节点已超时');
  });
});

describe('generateUrgentReminderText', () => {
  test('生成紧急催办文本包含紧急标记', () => {
    const request = createMockRequest();
    const node = request.nodes[0];
    const text = generateUrgentReminderText(request, node);

    expect(text).toContain('【紧急催办】');
    expect(text).toContain(request.title);
    expect(text).toContain(request.applicant);
    expect(text).toContain(node.name);
    expect(text).toContain(node.assignee);
  });

  test('生成紧急催办文本包含边框装饰', () => {
    const request = createMockRequest();
    const node = request.nodes[0];
    const text = generateUrgentReminderText(request, node);

    expect(text).toContain('╔══════════════════════════════════════╗');
    expect(text).toContain('╚══════════════════════════════════════╝');
  });

  test('严重超时节点包含严重超时提示', () => {
    const now = new Date();
    const fiveDaysAgo = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000);
    const request = createMockRequest();
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: fiveDaysAgo.toISOString(),
      expectedDuration: 1440,
    });

    const text = generateUrgentReminderText(request, node);

    expect(text).toContain('【严重超时】');
  });
});

describe('buildReminderCard', () => {
  test('构建已完成节点催办卡片', () => {
    const request = createMockRequest();
    const node = createMockNode({ status: NodeStatus.Completed });
    const card = buildReminderCard(request, node);

    expect(card.nodeName).toBe(node.name);
    expect(card.assignee).toBe(node.assignee);
    expect(card.department).toBe(node.department);
    expect(card.suggestedAction).toBe('该节点已完成，无需催办');
  });

  test('构建已跳过节点催办卡片', () => {
    const request = createMockRequest();
    const node = createMockNode({ status: NodeStatus.Skipped });
    const card = buildReminderCard(request, node);

    expect(card.suggestedAction).toBe('该节点已跳过');
  });

  test('构建严重超时节点催办卡片', () => {
    const now = new Date();
    const fiveDaysAgo = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000);
    const request = createMockRequest();
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: fiveDaysAgo.toISOString(),
      expectedDuration: 1440,
    });

    const card = buildReminderCard(request, node);

    expect(card.title).toBe('紧急催办提醒');
    expect(card.overdueLevel).toBe('critical');
    expect(card.suggestedAction).toContain('已严重超时');
  });

  test('构建普通等待中节点催办卡片', () => {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000); // 1 hour ago
    const request = createMockRequest();
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: oneHourAgo.toISOString(),
      expectedDuration: 1440, // 24 hours expected
    });
    const card = buildReminderCard(request, node);

    expect(card.title).toBe('催办提醒');
    expect(card.waitingTime).toBeTruthy();
    expect(card.suggestedAction).toContain('等待中');
  });

  test('催办卡片包含请求信息', () => {
    const request = createMockRequest({ priority: 'urgent' });
    const node = request.nodes[0];
    const card = buildReminderCard(request, node);

    expect(card.requestTitle).toBe(request.title);
    expect(card.priority).toBe('urgent');
  });
});

describe('getNodeStatusText', () => {
  test('返回各状态的中文描述', () => {
    expect(getNodeStatusText(NodeStatus.Waiting)).toBe('等待中');
    expect(getNodeStatusText(NodeStatus.Active)).toBe('处理中');
    expect(getNodeStatusText(NodeStatus.Completed)).toBe('已完成');
    expect(getNodeStatusText(NodeStatus.Skipped)).toBe('已跳过');
    expect(getNodeStatusText(NodeStatus.Overdue)).toBe('已超时');
  });
});

describe('getPriorityText', () => {
  test('返回各紧急程度的中文描述', () => {
    expect(getPriorityText('low')).toBe('低');
    expect(getPriorityText('normal')).toBe('普通');
    expect(getPriorityText('high')).toBe('高');
    expect(getPriorityText('urgent')).toBe('紧急');
  });

  test('未知紧急程度返回原值', () => {
    expect(getPriorityText('unknown' as any)).toBe('unknown');
  });
});