/**
 * 状态计算引擎单元测试
 */

import {
  calculateRequestStatus,
  calculateNodeOverdue,
  calculateNodeWaitingTime,
  calculateOverdueLevel,
  calculateReminderPriority,
  getOverdueNodes,
  getNextPendingNode,
  getStuckRequests,
  getStuckReason,
  getNextAction,
  getNodeTimeline,
} from '../engine';
import { SignRequest, SignNode, SignStatus, NodeStatus } from '../../shared/types';

// Mock the current time to a fixed value for consistent testing
const FIXED_NOW = new Date('2026-04-30T12:00:00Z');

function createMockNode(overrides: Partial<SignNode> = {}): SignNode {
  const defaultNode: SignNode = {
    id: 'node-1',
    name: '科室主任签字',
    type: 'department_head',
    typeName: '科室主任',
    assignee: '张主任',
    department: '医务科',
    status: NodeStatus.Waiting,
    enteredAt: new Date(FIXED_NOW.getTime() - 60 * 60 * 1000).toISOString(), // 1 hour ago
    expectedDuration: 120, // 2 hours
  };
  return { ...defaultNode, ...overrides };
}

function createMockRequest(overrides: Partial<SignRequest> = {}): SignRequest {
  const defaultRequest: SignRequest = {
    id: 'req-1',
    title: '手术申请',
    applicant: '李医生',
    department: '外科',
    createdAt: new Date(FIXED_NOW.getTime() - 24 * 60 * 60 * 1000).toISOString(), // 1 day ago
    updatedAt: new Date().toISOString(),
    nodes: [createMockNode()],
    status: SignStatus.Pending,
    priority: 'normal',
  };
  return { ...defaultRequest, ...overrides };
}

describe('calculateRequestStatus', () => {
  it('should return Cancelled if request is explicitly cancelled', () => {
    const request = createMockRequest({ status: SignStatus.Cancelled });
    expect(calculateRequestStatus(request)).toBe(SignStatus.Cancelled);
  });

  it('should return Completed if request is explicitly completed', () => {
    const request = createMockRequest({ status: SignStatus.Completed });
    expect(calculateRequestStatus(request)).toBe(SignStatus.Completed);
  });

  it('should return Completed if all nodes are completed', () => {
    const request = createMockRequest({
      status: SignStatus.InProgress,
      nodes: [
        createMockNode({ id: 'n1', status: NodeStatus.Completed }),
        createMockNode({ id: 'n2', status: NodeStatus.Completed }),
      ],
    });
    expect(calculateRequestStatus(request)).toBe(SignStatus.Completed);
  });

  it('should return Completed if all nodes are completed or skipped', () => {
    const request = createMockRequest({
      status: SignStatus.InProgress,
      nodes: [
        createMockNode({ id: 'n1', status: NodeStatus.Completed }),
        createMockNode({ id: 'n2', status: NodeStatus.Skipped }),
      ],
    });
    expect(calculateRequestStatus(request)).toBe(SignStatus.Completed);
  });

  it('should return InProgress if any node is active', () => {
    const request = createMockRequest({
      status: SignStatus.Pending,
      nodes: [
        createMockNode({ id: 'n1', status: NodeStatus.Completed }),
        createMockNode({ id: 'n2', status: NodeStatus.Active }),
      ],
    });
    expect(calculateRequestStatus(request)).toBe(SignStatus.InProgress);
  });

  it('should return Pending if all nodes are waiting', () => {
    const request = createMockRequest({
      status: SignStatus.Pending,
      nodes: [
        createMockNode({ id: 'n1', status: NodeStatus.Waiting }),
        createMockNode({ id: 'n2', status: NodeStatus.Waiting }),
      ],
    });
    expect(calculateRequestStatus(request)).toBe(SignStatus.Pending);
  });

  it('should return InProgress if nodes have mixed waiting and completed', () => {
    const request = createMockRequest({
      status: SignStatus.InProgress,
      nodes: [
        createMockNode({ id: 'n1', status: NodeStatus.Completed }),
        createMockNode({ id: 'n2', status: NodeStatus.Waiting }),
      ],
    });
    expect(calculateRequestStatus(request)).toBe(SignStatus.InProgress);
  });
});

describe('calculateNodeOverdue', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should return false if node is completed', () => {
    const node = createMockNode({ status: NodeStatus.Completed });
    expect(calculateNodeOverdue(node)).toBe(false);
  });

  it('should return false if node is skipped', () => {
    const node = createMockNode({ status: NodeStatus.Skipped });
    expect(calculateNodeOverdue(node)).toBe(false);
  });

  it('should return false if waiting time is within expected duration', () => {
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 60 * 60 * 1000).toISOString(), // 1 hour ago
      expectedDuration: 120, // 2 hours
    });
    expect(calculateNodeOverdue(node)).toBe(false);
  });

  it('should return true if waiting time exceeds expected duration', () => {
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 3 * 60 * 60 * 1000).toISOString(), // 3 hours ago
      expectedDuration: 120, // 2 hours
    });
    expect(calculateNodeOverdue(node)).toBe(true);
  });

  it('should return true for active node exceeding duration', () => {
    const node = createMockNode({
      status: NodeStatus.Active,
      enteredAt: new Date(FIXED_NOW.getTime() - 5 * 60 * 60 * 1000).toISOString(), // 5 hours ago
      expectedDuration: 60, // 1 hour
    });
    expect(calculateNodeOverdue(node)).toBe(true);
  });
});

describe('calculateNodeWaitingTime', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should calculate waiting time in minutes', () => {
    const node = createMockNode({
      enteredAt: new Date(FIXED_NOW.getTime() - 90 * 60 * 1000).toISOString(), // 90 minutes ago
    });
    expect(calculateNodeWaitingTime(node)).toBe(90);
  });

  it('should return 0 for node entered now', () => {
    const node = createMockNode({
      enteredAt: FIXED_NOW.toISOString(),
    });
    expect(calculateNodeWaitingTime(node)).toBe(0);
  });

  it('should handle multi-day waiting', () => {
    const node = createMockNode({
      enteredAt: new Date(FIXED_NOW.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(), // 2 days ago
    });
    expect(calculateNodeWaitingTime(node)).toBe(2 * 24 * 60); // 2880 minutes
  });
});

describe('calculateOverdueLevel', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should return none for completed nodes', () => {
    const node = createMockNode({ status: NodeStatus.Completed });
    expect(calculateOverdueLevel(node)).toBe('none');
  });

  it('should return none for skipped nodes', () => {
    const node = createMockNode({ status: NodeStatus.Skipped });
    expect(calculateOverdueLevel(node)).toBe('none');
  });

  it('should return none if within warning threshold (24h)', () => {
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 20 * 60 * 60 * 1000).toISOString(), // 20 hours ago
      expectedDuration: 60,
    });
    expect(calculateOverdueLevel(node)).toBe('none');
  });

  it('should return warning if over 24h but under 72h', () => {
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 30 * 60 * 60 * 1000).toISOString(), // 30 hours ago
      expectedDuration: 60,
    });
    expect(calculateOverdueLevel(node)).toBe('warning');
  });

  it('should return critical if over 72h', () => {
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 80 * 60 * 60 * 1000).toISOString(), // 80 hours ago
      expectedDuration: 60,
    });
    expect(calculateOverdueLevel(node)).toBe('critical');
  });
});

describe('calculateReminderPriority', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should calculate base priority for normal non-overdue request', () => {
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 30 * 60 * 1000).toISOString(), // 30 mins ago
      expectedDuration: 120,
    });
    const request = createMockRequest({
      priority: 'normal',
      status: SignStatus.Pending,
      createdAt: FIXED_NOW.toISOString(), // created now so no daysOld bonus
    });
    // Base priority 5 (normal) + 0 (no overdue) + 0 (not stuck)
    expect(calculateReminderPriority(request, node)).toBe(5);
  });

  it('should add 30 points for critical overdue', () => {
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 80 * 60 * 60 * 1000).toISOString(), // 80 hours ago
      expectedDuration: 60,
    });
    const request = createMockRequest({ priority: 'normal' });
    // 5 (normal) + 30 (critical) + extra for time overdue
    const priority = calculateReminderPriority(request, node);
    expect(priority).toBeGreaterThanOrEqual(35);
  });

  it('should add 20 points for urgent priority', () => {
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 30 * 60 * 1000).toISOString(), // 30 mins ago
      expectedDuration: 120,
    });
    const request = createMockRequest({
      priority: 'urgent',
      createdAt: FIXED_NOW.toISOString(), // created now so no daysOld bonus
    });
    // 20 (urgent) + 0 (no overdue)
    expect(calculateReminderPriority(request, node)).toBe(20);
  });

  it('should add points for overdue waiting time', () => {
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 3 * 60 * 60 * 1000).toISOString(), // 3 hours ago
      expectedDuration: 60, // 1 hour expected
    });
    const request = createMockRequest({ priority: 'normal' });
    // 5 (normal) + extra for 2+ hours overdue = +2 (capped at 20)
    const priority = calculateReminderPriority(request, node);
    expect(priority).toBeGreaterThanOrEqual(7);
  });
});

describe('getOverdueNodes', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should return empty array when no overdue nodes', () => {
    const requests = [
      createMockRequest({
        nodes: [
          createMockNode({
            id: 'n1',
            enteredAt: new Date(FIXED_NOW.getTime() - 30 * 60 * 1000).toISOString(),
            expectedDuration: 120,
          }),
        ],
      }),
    ];
    expect(getOverdueNodes(requests)).toHaveLength(0);
  });

  it('should return overdue nodes', () => {
    const requests = [
      createMockRequest({
        nodes: [
          createMockNode({
            id: 'n1',
            status: NodeStatus.Waiting,
            enteredAt: new Date(FIXED_NOW.getTime() - 5 * 60 * 60 * 1000).toISOString(), // 5 hours ago
            expectedDuration: 60, // 1 hour
          }),
        ],
      }),
    ];
    const overdue = getOverdueNodes(requests);
    expect(overdue).toHaveLength(1);
    expect(overdue[0].id).toBe('n1');
  });

  it('should not return completed nodes even if they were overdue', () => {
    const requests = [
      createMockRequest({
        nodes: [
          createMockNode({
            id: 'n1',
            status: NodeStatus.Completed, // completed, so not overdue
            enteredAt: new Date(FIXED_NOW.getTime() - 5 * 60 * 60 * 1000).toISOString(),
            expectedDuration: 60,
          }),
        ],
      }),
    ];
    expect(getOverdueNodes(requests)).toHaveLength(0);
  });

  it('should handle multiple requests', () => {
    const requests = [
      createMockRequest({
        id: 'req-1',
        nodes: [
          createMockNode({
            id: 'n1',
            status: NodeStatus.Waiting,
            enteredAt: new Date(FIXED_NOW.getTime() - 5 * 60 * 60 * 1000).toISOString(),
            expectedDuration: 60,
          }),
        ],
      }),
      createMockRequest({
        id: 'req-2',
        nodes: [
          createMockNode({
            id: 'n2',
            status: NodeStatus.Waiting,
            enteredAt: new Date(FIXED_NOW.getTime() - 30 * 60 * 1000).toISOString(), // not overdue
            expectedDuration: 120,
          }),
        ],
      }),
    ];
    const overdue = getOverdueNodes(requests);
    expect(overdue).toHaveLength(1);
    expect(overdue[0].id).toBe('n1');
  });
});

describe('getNextPendingNode', () => {
  it('should return first waiting node', () => {
    const request = createMockRequest({
      nodes: [
        createMockNode({ id: 'n1', status: NodeStatus.Waiting }),
        createMockNode({ id: 'n2', status: NodeStatus.Waiting }),
      ],
    });
    expect(getNextPendingNode(request)?.id).toBe('n1');
  });

  it('should return first active node if no waiting', () => {
    const request = createMockRequest({
      nodes: [
        createMockNode({ id: 'n1', status: NodeStatus.Completed }),
        createMockNode({ id: 'n2', status: NodeStatus.Active }),
        createMockNode({ id: 'n3', status: NodeStatus.Waiting }),
      ],
    });
    expect(getNextPendingNode(request)?.id).toBe('n2');
  });

  it('should return null if all nodes completed', () => {
    const request = createMockRequest({
      nodes: [
        createMockNode({ id: 'n1', status: NodeStatus.Completed }),
        createMockNode({ id: 'n2', status: NodeStatus.Completed }),
      ],
    });
    expect(getNextPendingNode(request)).toBeNull();
  });

  it('should skip completed and skipped nodes', () => {
    const request = createMockRequest({
      nodes: [
        createMockNode({ id: 'n1', status: NodeStatus.Completed }),
        createMockNode({ id: 'n2', status: NodeStatus.Skipped }),
        createMockNode({ id: 'n3', status: NodeStatus.Waiting }),
      ],
    });
    expect(getNextPendingNode(request)?.id).toBe('n3');
  });
});

describe('getStuckRequests', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should return empty array when no stuck requests', () => {
    const requests = [
      createMockRequest({
        id: 'req-1',
        status: SignStatus.InProgress,
        nodes: [
          createMockNode({
            id: 'n1',
            status: NodeStatus.Waiting,
            enteredAt: new Date(FIXED_NOW.getTime() - 30 * 60 * 1000).toISOString(), // 30 mins ago
            expectedDuration: 60,
          }),
        ],
      }),
    ];
    expect(getStuckRequests(requests)).toHaveLength(0);
  });

  it('should return requests stuck over threshold (7 days)', () => {
    const requests = [
      createMockRequest({
        id: 'req-1',
        status: SignStatus.InProgress,
        nodes: [
          createMockNode({
            id: 'n1',
            status: NodeStatus.Waiting,
            enteredAt: new Date(FIXED_NOW.getTime() - 8 * 24 * 60 * 60 * 1000).toISOString(), // 8 days ago
            expectedDuration: 60,
          }),
        ],
      }),
    ];
    expect(getStuckRequests(requests)).toHaveLength(1);
    expect(getStuckRequests(requests)[0].id).toBe('req-1');
  });

  it('should not include completed requests', () => {
    const requests = [
      createMockRequest({
        id: 'req-1',
        status: SignStatus.Completed,
        nodes: [
          createMockNode({
            id: 'n1',
            status: NodeStatus.Waiting,
            enteredAt: new Date(FIXED_NOW.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString(), // 10 days ago
            expectedDuration: 60,
          }),
        ],
      }),
    ];
    expect(getStuckRequests(requests)).toHaveLength(0);
  });

  it('should not include cancelled requests', () => {
    const requests = [
      createMockRequest({
        id: 'req-1',
        status: SignStatus.Cancelled,
        nodes: [
          createMockNode({
            id: 'n1',
            status: NodeStatus.Waiting,
            enteredAt: new Date(FIXED_NOW.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString(),
            expectedDuration: 60,
          }),
        ],
      }),
    ];
    expect(getStuckRequests(requests)).toHaveLength(0);
  });
});

describe('getStuckReason', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should return "会签已完成" for completed requests', () => {
    const request = createMockRequest({
      status: SignStatus.Completed,
      nodes: [createMockNode({ status: NodeStatus.Completed })],
    });
    expect(getStuckReason(request)).toBe('会签已完成');
  });

  it('should return "会签已取消" for cancelled requests', () => {
    const request = createMockRequest({
      status: SignStatus.Cancelled,
      nodes: [createMockNode({ status: NodeStatus.Completed })],
    });
    expect(getStuckReason(request)).toBe('会签已取消');
  });

  it('should return critical stuck reason for critical overdue nodes', () => {
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 80 * 60 * 60 * 1000).toISOString(), // 80 hours ago
      expectedDuration: 60,
      name: '医务科审批',
    });
    const request = createMockRequest({
      status: SignStatus.InProgress,
      nodes: [node],
    });
    const reason = getStuckReason(request);
    expect(reason).toContain('医务科审批');
    expect(reason).toContain('已超时');
  });

  it('should return warning reason for warning level nodes', () => {
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 30 * 60 * 60 * 1000).toISOString(), // 30 hours ago
      expectedDuration: 60,
      name: '医保办审核',
    });
    const request = createMockRequest({
      status: SignStatus.InProgress,
      nodes: [node],
    });
    const reason = getStuckReason(request);
    expect(reason).toContain('医保办审核');
    expect(reason).toContain('等待时间较长');
  });
});

describe('getNextAction', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should return "会签流程已结束" when no pending nodes', () => {
    const request = createMockRequest({
      status: SignStatus.Completed,
      nodes: [createMockNode({ status: NodeStatus.Completed })],
    });
    expect(getNextAction(request)).toBe('会签流程已结束');
  });

  it('should recommend urgent reminder for critical overdue', () => {
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 80 * 60 * 60 * 1000).toISOString(), // 80 hours ago
      expectedDuration: 60,
      name: '财务处审批',
      assignee: '王财务',
      department: '财务处',
    });
    const request = createMockRequest({
      status: SignStatus.InProgress,
      priority: 'urgent',
      nodes: [node],
    });
    const action = getNextAction(request);
    expect(action).toContain('紧急催办');
    expect(action).toContain('财务处审批');
  });

  it('should recommend normal reminder for normal priority', () => {
    const node = createMockNode({
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 30 * 60 * 1000).toISOString(), // 30 mins ago
      expectedDuration: 120,
      name: '质控科',
      assignee: '刘质控',
    });
    const request = createMockRequest({
      status: SignStatus.InProgress,
      priority: 'normal',
      nodes: [node],
    });
    const action = getNextAction(request);
    expect(action).toContain('质控科');
    expect(action).toContain('刘质控');
  });
});

describe('getNodeTimeline', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should return timeline entries for all nodes', () => {
    const node1 = createMockNode({
      id: 'n1',
      status: NodeStatus.Completed,
      enteredAt: new Date(FIXED_NOW.getTime() - 5 * 60 * 60 * 1000).toISOString(), // 5 hours ago
      expectedDuration: 60,
    });
    const node2 = createMockNode({
      id: 'n2',
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 30 * 60 * 1000).toISOString(), // 30 mins ago
      expectedDuration: 120,
    });
    const request = createMockRequest({
      nodes: [node1, node2],
    });

    const timeline = getNodeTimeline(request);

    expect(timeline).toHaveLength(2);
    expect(timeline[0].node.id).toBe('n1');
    expect(timeline[0].isOverdue).toBe(false); // completed
    expect(timeline[1].node.id).toBe('n2');
    expect(timeline[1].isOverdue).toBe(false); // waiting time < expected duration
  });

  it('should mark overdue nodes correctly', () => {
    const node = createMockNode({
      id: 'n1',
      status: NodeStatus.Waiting,
      enteredAt: new Date(FIXED_NOW.getTime() - 5 * 60 * 60 * 1000).toISOString(), // 5 hours ago
      expectedDuration: 60, // 1 hour
    });
    const request = createMockRequest({ nodes: [node] });

    const timeline = getNodeTimeline(request);

    expect(timeline[0].isOverdue).toBe(true); // waiting time 5h > expected 1h
    expect(timeline[0].overdueLevel).toBe('none'); // but 5h < 24h warning threshold
  });
});