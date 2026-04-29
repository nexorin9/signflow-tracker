import * as fs from 'fs';
import * as path from 'path';
import { SignRequest, SignNode, SignStatus, NodeStatus } from '../shared/types';

// 节点类型配置
const NODE_TYPES = [
  { type: 'department_head', typeName: '科室主任', defaultDuration: 1440 }, // 24h
  { type: 'medical_affairs', typeName: '医务科', defaultDuration: 2880 }, // 48h
  { type: 'insurance_office', typeName: '医保办', defaultDuration: 2880 }, // 48h
  { type: 'finance', typeName: '财务处', defaultDuration: 4320 }, // 72h
  { type: 'quality_control', typeName: '质控办', defaultDuration: 1440 }, // 24h
  { type: 'pharmacy', typeName: '药学部', defaultDuration: 2880 }, // 48h
];

// 部门和签字人配置
const DEPARTMENTS = [
  '呼吸内科', '心血管内科', '消化内科', '神经内科', '骨科', '普外科',
  '泌尿外科', '神经外科', '妇产科', '儿科', '急诊科', '重症医学科',
];

const ASSIGNEES = [
  '张主任', '李主任', '王主任', '刘主任', '陈主任', '杨主任',
  '赵主任', '黄主任', '周主任', '吴主任', '徐主任', '孙主任',
];

const REQUEST_TITLES = [
  '新增耗材采购申请',
  '大型设备采购论证',
  '新技术项目开展申请',
  '外出进修人员审批',
  '学术会议参会申请',
  '科研项目经费申请',
  '特殊用药申请',
  '医保限定用药审批',
  '医疗纠纷处理',
  '患者投诉处理',
  '科室人员调配',
  '绩效工资调整',
  '固定资产报废',
  '信息系统升级',
  '危急值报告处理',
  '输血申请审批',
  '重大手术审批',
  '病历复印审批',
  '医保管控申诉',
  '超说明书用药申请',
];

const REQUEST_SUMMARIES = [
  '因临床业务需要，拟采购以下耗材',
  '根据等级医院评审要求，需添置以下设备',
  '拟开展以下新技术项目，填补本院空白',
  '科室业务发展需要，选派业务骨干外出进修',
  '相关学术会议对本院业务发展有重要促进作用',
  '科研项目已获批立项，需申请经费支持',
  '患者病情需要，使用医保限定药品',
  '医保智能审核发现疑似违规，需人工复核',
  '患者家属对诊疗过程存在异议',
  '患者对就医体验提出投诉',
  '科室人员结构优化配置',
  '根据绩效考核结果，调整绩效工资',
  '部分固定资产老旧，需报废处理',
  '现有信息系统功能不足，需升级',
  '检验科报告危急值，需临床及时处理',
  '患者需要输血治疗',
  '拟开展高难度手术',
  '患者申请复印病历',
  '医保扣款存在异议',
  '临床需要使用超出说明书适应症的药品',
];

/**
 * 生成随机ID
 */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * 生成随机时间戳
 * @param daysAgo 从多少天前到现在
 * @param hoursRange 时间范围（小时）
 */
function generateTimestamp(daysAgo: number, hoursRange: number = 24): string {
  const now = Date.now();
  const baseTime = now - daysAgo * 24 * 60 * 60 * 1000;
  const randomOffset = Math.random() * hoursRange * 60 * 60 * 1000;
  return new Date(baseTime + randomOffset).toISOString();
}

/**
 * 生成单个会签节点
 */
function generateNode(
  type: typeof NODE_TYPES[number],
  enteredAt: string,
  status: NodeStatus
): SignNode {
  const node: SignNode = {
    id: generateId(),
    name: `${type.typeName}审批`,
    type: type.type as SignNode['type'],
    typeName: type.typeName,
    assignee: ASSIGNEES[Math.floor(Math.random() * ASSIGNEES.length)],
    department: DEPARTMENTS[Math.floor(Math.random() * DEPARTMENTS.length)],
    status,
    enteredAt,
    expectedDuration: type.defaultDuration,
  };

  if (status === NodeStatus.Completed) {
    const enteredTime = new Date(enteredAt).getTime();
    const duration = type.defaultDuration * (0.5 + Math.random()); // 0.5-1.5倍预期
    node.completedAt = new Date(enteredTime + duration * 60 * 1000).toISOString();
    node.actualDuration = Math.floor(duration);
  }

  return node;
}

/**
 * 生成真实会签节点列表
 * 根据会签申请状态，生成不同进度的节点
 */
function generateRealisticNodes(requestStatus: SignStatus): SignNode[] {
  // 随机选择节点数量（3-6个）
  const nodeCount = 3 + Math.floor(Math.random() * 4);
  const selectedTypes = [...NODE_TYPES]
    .sort(() => Math.random() - 0.5)
    .slice(0, nodeCount);

  const nodes: SignNode[] = [];
  let currentTime = generateTimestamp(10, 48); // 申请时间

  selectedTypes.forEach((type, index) => {
    let status: NodeStatus;
    let completedAt: string | undefined;

    if (requestStatus === SignStatus.Completed) {
      // 已完成的申请：所有节点都完成
      status = NodeStatus.Completed;
      const duration = type.defaultDuration * (0.3 + Math.random() * 0.7);
      completedAt = new Date(new Date(currentTime).getTime() + duration * 60 * 1000).toISOString();
    } else if (requestStatus === SignStatus.Cancelled) {
      // 已取消的申请：部分节点取消
      if (index < nodeCount - 1) {
        status = NodeStatus.Completed;
        const duration = type.defaultDuration * (0.3 + Math.random() * 0.7);
        completedAt = new Date(new Date(currentTime).getTime() + duration * 60 * 1000).toISOString();
      } else {
        status = NodeStatus.Skipped;
      }
    } else {
      // 进行中或待处理：根据索引决定状态
      if (index < nodeCount - 2) {
        status = NodeStatus.Completed;
        const duration = type.defaultDuration * (0.3 + Math.random() * 0.7);
        completedAt = new Date(new Date(currentTime).getTime() + duration * 60 * 1000).toISOString();
        currentTime = completedAt;
      } else if (index === nodeCount - 2) {
        status = NodeStatus.Active;
      } else {
        status = NodeStatus.Waiting;
      }
    }

    const node = generateNode(type, currentTime, status);
    if (completedAt) {
      node.completedAt = completedAt;
      node.actualDuration = Math.floor(
        (new Date(completedAt).getTime() - new Date(currentTime).getTime()) / 60000
      );
    }
    nodes.push(node);
    currentTime = node.completedAt || node.enteredAt;
  });

  return nodes;
}

/**
 * 计算会签申请状态
 */
function calculateRequestStatus(nodes: SignNode[]): SignStatus {
  if (nodes.every(n => n.status === NodeStatus.Completed || n.status === NodeStatus.Skipped)) {
    return SignStatus.Completed;
  }
  if (nodes.some(n => n.status === NodeStatus.Waiting || n.status === NodeStatus.Active)) {
    return SignStatus.InProgress;
  }
  return SignStatus.Pending;
}

/**
 * 生成单个会签申请
 */
function generateSignRequest(): SignRequest {
  // 随机状态分布：40%进行中，30%已完成，20%待处理，10%已取消
  const statusRand = Math.random();
  let status: SignStatus;
  if (statusRand < 0.4) {
    status = SignStatus.InProgress;
  } else if (statusRand < 0.7) {
    status = SignStatus.Completed;
  } else if (statusRand < 0.9) {
    status = SignStatus.Pending;
  } else {
    status = SignStatus.Cancelled;
  }

  const createdAt = generateTimestamp(15, 72);
  const nodes = generateRealisticNodes(status);
  const titleIndex = Math.floor(Math.random() * REQUEST_TITLES.length);

  return {
    id: generateId(),
    title: REQUEST_TITLES[titleIndex],
    applicant: ASSIGNEES[Math.floor(Math.random() * ASSIGNEES.length)],
    department: DEPARTMENTS[Math.floor(Math.random() * DEPARTMENTS.length)],
    createdAt,
    updatedAt: new Date().toISOString(),
    nodes,
    status: calculateRequestStatus(nodes),
    priority: ['low', 'normal', 'high', 'urgent'][Math.floor(Math.random() * 4)] as SignRequest['priority'],
    summary: REQUEST_SUMMARIES[titleIndex],
    attachments: Math.floor(Math.random() * 5),
    remark: Math.random() > 0.7 ? '请优先处理' : undefined,
  };
}

/**
 * 生成多个会签申请
 */
function generateSignRequests(count: number): SignRequest[] {
  const requests: SignRequest[] = [];
  for (let i = 0; i < count; i++) {
    requests.push(generateSignRequest());
  }
  return requests;
}

/**
 * 保存数据到文件
 */
function saveToFile(data: SignRequest[], filepath: string): void {
  const dir = path.dirname(filepath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filepath, JSON.stringify(data, null, 2), 'utf-8');
  console.log(`已生成 ${data.length} 条会签申请数据`);
  console.log(`数据已保存到: ${filepath}`);
}

/**
 * 主函数
 */
function main(): void {
  const count = 10 + Math.floor(Math.random() * 11); // 10-20条
  const requests = generateSignRequests(count);

  const dataDir = path.join(__dirname, '..', '..', 'data');
  const outputPath = path.join(dataDir, 'signrequests.json');

  saveToFile(requests, outputPath);

  // 统计信息
  const statusCount: Record<string, number> = {};
  requests.forEach(r => {
    statusCount[r.status] = (statusCount[r.status] || 0) + 1;
  });
  console.log('\n数据统计:');
  Object.entries(statusCount).forEach(([status, count]) => {
    console.log(`  ${status}: ${count}`);
  });
}

main();