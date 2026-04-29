/**
 * 催办路由
 * POST /api/reminders - 生成催办提醒
 */

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { StorageService } from '../storage';
import {
  buildReminderCard,
  generateReminderText,
  generateUrgentReminderText,
} from '../reminder';
import { ReminderRecord, NodeStatus, ReminderTemplate } from '../../shared/types';
import { getWebSocketServer } from '../websocket';

const router = Router();
const storage = new StorageService();

// 催办记录存储（内存中，用于追踪催办历史）
const reminderRecords: Map<string, ReminderRecord> = new Map();

/**
 * POST /api/reminders - 生成催办提醒
 * 请求体: { requestId: string, nodeId: string, reminderType?: 'normal' | 'urgent' | 'critical' }
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const { requestId, nodeId, reminderType = 'normal' } = req.body;

    // 验证请求参数
    if (!requestId || !nodeId) {
      res.status(400).json({
        error: '参数错误',
        message: 'requestId 和 nodeId 是必填参数',
      });
      return;
    }

    // 验证催办类型
    if (!['normal', 'urgent', 'critical'].includes(reminderType)) {
      res.status(400).json({
        error: '参数错误',
        message: 'reminderType 必须是 normal、urgent 或 critical',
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
    const node = signRequest.nodes.find(n => n.id === nodeId);
    if (!node) {
      res.status(404).json({
        error: '未找到',
        message: `节点 ${nodeId} 不存在`,
      });
      return;
    }

    // 验证节点状态（已完成或已跳过的节点不需要催办）
    if (node.status === NodeStatus.Completed) {
      res.status(400).json({
        error: '状态错误',
        message: `节点「${node.name}」已完成，无需催办`,
      });
      return;
    }

    if (node.status === NodeStatus.Skipped) {
      res.status(400).json({
        error: '状态错误',
        message: `节点「${node.name}」已跳过，无需催办`,
      });
      return;
    }

    // 创建催办记录
    const reminderRecord = createReminderRecord(requestId, nodeId, reminderType);

    // 构建催办卡片
    const reminderCard = buildReminderCard(signRequest, node);

    // 根据催办类型生成不同格式的文本
    let reminderText: string;
    if (reminderType === 'critical' || reminderCard.overdueLevel === 'critical') {
      reminderText = generateUrgentReminderText(signRequest, node);
    } else if (reminderType === 'urgent' || reminderCard.overdueLevel === 'warning') {
      reminderText = generateReminderText(signRequest, node);
    } else {
      reminderText = generateReminderText(signRequest, node);
    }

    // 触发 WebSocket 广播
    const wsServer = getWebSocketServer();
    wsServer.broadcastNewReminder(requestId, nodeId, reminderCard);

    // 返回催办结果
    res.status(201).json({
      success: true,
      reminder: {
        id: reminderRecord.id,
        requestId: reminderRecord.requestId,
        nodeId: reminderRecord.nodeId,
        reminderType: reminderRecord.reminderType,
        createdAt: reminderRecord.createdAt,
      },
      card: reminderCard,
      text: reminderText,
      message: '催办提醒已生成',
    });
  } catch (error) {
    console.error('[Reminders] Error creating reminder:', error);
    res.status(500).json({
      error: '服务器错误',
      message: '生成催办提醒失败',
    });
  }
});

/**
 * GET /api/reminders - 获取催办记录列表
 * 查询参数: requestId (可选) - 按会签申请筛选
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const { requestId } = req.query;

    let records = Array.from(reminderRecords.values());

    // 按会签申请筛选
    if (requestId) {
      records = records.filter(r => r.requestId === requestId);
    }

    // 按时间倒序
    records.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    // 补充会签申请和节点信息
    const enrichedRecords = records.map(record => {
      const signRequest = storage.getRequestById(record.requestId);
      const node = signRequest?.nodes.find(n => n.id === record.nodeId);

      return {
        ...record,
        requestTitle: signRequest?.title,
        nodeName: node?.name,
        assignee: node?.assignee,
      };
    });

    res.json({
      data: enrichedRecords,
      total: enrichedRecords.length,
    });
  } catch (error) {
    console.error('[Reminders] Error fetching reminders:', error);
    res.status(500).json({
      error: '服务器错误',
      message: '获取催办记录失败',
    });
  }
});

/**
 * GET /api/reminders/:id - 获取单个催办记录
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const record = reminderRecords.get(id);
    if (!record) {
      res.status(404).json({
        error: '未找到',
        message: `催办记录 ${id} 不存在`,
      });
      return;
    }

    // 补充会签申请和节点信息
    const signRequest = storage.getRequestById(record.requestId);
    const node = signRequest?.nodes.find(n => n.id === record.nodeId);
    const card = signRequest ? buildReminderCard(signRequest, node!) : null;
    const text = signRequest && node
      ? (record.reminderType === 'critical' ? generateUrgentReminderText(signRequest, node) : generateReminderText(signRequest, node))
      : '';

    res.json({
      ...record,
      requestTitle: signRequest?.title,
      nodeName: node?.name,
      assignee: node?.assignee,
      card,
      text,
    });
  } catch (error) {
    console.error('[Reminders] Error fetching reminder:', error);
    res.status(500).json({
      error: '服务器错误',
      message: '获取催办记录失败',
    });
  }
});

/**
 * POST /api/reminders/send - 推送催办通知
 * 请求体: { reminderId: string, channel: 'wechat' | 'dingtalk' | 'print' }
 */
router.post('/send', async (req: Request, res: Response) => {
  try {
    const { reminderId, channel = 'print' } = req.body;

    // 验证请求参数
    if (!reminderId) {
      res.status(400).json({
        error: '参数错误',
        message: 'reminderId 是必填参数',
      });
      return;
    }

    // 验证推送渠道
    if (!['wechat', 'dingtalk', 'print'].includes(channel)) {
      res.status(400).json({
        error: '参数错误',
        message: 'channel 必须是 wechat、dingtalk 或 print',
      });
      return;
    }

    // 验证催办记录存在
    const reminderRecord = reminderRecords.get(reminderId);
    if (!reminderRecord) {
      res.status(404).json({
        error: '未找到',
        message: `催办记录 ${reminderId} 不存在`,
      });
      return;
    }

    // 获取会签申请和节点信息
    const signRequest = storage.getRequestById(reminderRecord.requestId);
    if (!signRequest) {
      res.status(404).json({
        error: '未找到',
        message: `会签申请 ${reminderRecord.requestId} 不存在`,
      });
      return;
    }

    const node = signRequest.nodes.find(n => n.id === reminderRecord.nodeId);
    if (!node) {
      res.status(404).json({
        error: '未找到',
        message: `节点 ${reminderRecord.nodeId} 不存在`,
      });
      return;
    }

    // 构建催办卡片
    const card = buildReminderCard(signRequest, node);
    const text = reminderRecord.reminderType === 'critical'
      ? generateUrgentReminderText(signRequest, node)
      : generateReminderText(signRequest, node);

    // 根据渠道发送
    let sender: ReminderSender;
    if (channel === 'wechat') {
      sender = new ReminderSender('wechat');
    } else if (channel === 'dingtalk') {
      sender = new ReminderSender('dingtalk');
    } else {
      sender = new ReminderSender('print');
    }

    const result = await sender.send(reminderId, card);

    res.json({
      success: true,
      reminderId,
      channel,
      result,
      message: channel === 'print'
        ? '已生成打印内容'
        : channel === 'wechat'
          ? '已推送到企业微信'
          : '已推送到钉钉',
    });
  } catch (error) {
    console.error('[Reminders] Error sending reminder:', error);
    res.status(500).json({
      error: '服务器错误',
      message: '推送催办通知失败',
    });
  }
});

/**
 * 催办发送器类
 */
class ReminderSender {
  private channel: 'wechat' | 'dingtalk' | 'print';

  constructor(channel: 'wechat' | 'dingtalk' | 'print') {
    this.channel = channel;
  }

  /**
   * 发送催办通知
   */
  async send(reminderId: string, card: ReminderTemplate): Promise<any> {
    const config = this.getConfig();

    if (this.channel === 'wechat') {
      return this.sendToWechat(config.wechatWebhookUrl, card);
    } else if (this.channel === 'dingtalk') {
      return this.sendToDingtalk(config.dingtalkWebhookUrl, card);
    } else {
      return this.fallbackToPrint(reminderId, card);
    }
  }

  /**
   * 发送到企业微信
   */
  private async sendToWechat(webhookUrl: string | undefined, card: ReminderTemplate): Promise<any> {
    if (!webhookUrl || webhookUrl === '') {
      // 返回模拟成功（未配置 Webhook）
      return {
        sent: false,
        reason: 'webhook_not_configured',
        message: '企业微信 Webhook 未配置',
        preview: this.formatWechatMessage(card),
      };
    }

    try {
      const message = this.formatWechatMessage(card);
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(message),
      });

      if (!response.ok) {
        const errorText = await response.text();
        return {
          sent: false,
          reason: 'http_error',
          status: response.status,
          message: `企业微信 API 返回错误: ${response.status}`,
          error: errorText,
        };
      }

      const result = await response.json();
      return {
        sent: true,
        message: '推送成功',
        wechatResult: result,
      };
    } catch (error: any) {
      return {
        sent: false,
        reason: 'network_error',
        message: `网络请求失败: ${error.message}`,
        preview: this.formatWechatMessage(card),
      };
    }
  }

  /**
   * 发送到钉钉
   */
  private async sendToDingtalk(webhookUrl: string | undefined, card: ReminderTemplate): Promise<any> {
    if (!webhookUrl || webhookUrl === '') {
      // 返回模拟成功（未配置 Webhook）
      return {
        sent: false,
        reason: 'webhook_not_configured',
        message: '钉钉 Webhook 未配置',
        preview: this.formatDingtalkMessage(card),
      };
    }

    try {
      const message = this.formatDingtalkMessage(card);
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(message),
      });

      if (!response.ok) {
        const errorText = await response.text();
        return {
          sent: false,
          reason: 'http_error',
          status: response.status,
          message: `钉钉 API 返回错误: ${response.status}`,
          error: errorText,
        };
      }

      const result = await response.json();
      return {
        sent: true,
        message: '推送成功',
        dingtalkResult: result,
      };
    } catch (error: any) {
      return {
        sent: false,
        reason: 'network_error',
        message: `网络请求失败: ${error.message}`,
        preview: this.formatDingtalkMessage(card),
      };
    }
  }

  /**
   * 格式化企业微信消息
   */
  private formatWechatMessage(card: ReminderTemplate): object {
    const color = card.overdueLevel === 'critical' ? 'red' : card.overdueLevel === 'warning' ? 'orange' : 'green';

    return {
      msgtype: 'markdown',
      markdown: {
        content: `### ${card.title}\n\n` +
          `**会签申请**: ${card.requestTitle}\n\n` +
          `**当前节点**: ${card.nodeName}\n\n` +
          `**负责人**: ${card.assignee}\n\n` +
          `**部门**: ${card.department}\n\n` +
          `**等待时间**: ${card.waitingTime}\n\n` +
          `**超时等级**: ${card.overdueLevel === 'critical' ? '🔴 严重超时' : card.overdueLevel === 'warning' ? '🟠 超时' : '🟢 正常'}\n\n` +
          `**建议操作**: ${card.suggestedAction}\n\n` +
          `---\n\n` +
          `> 点击查看详情: ${card.requestUrl}`,
      },
    };
  }

  /**
   * 格式化钉钉消息
   */
  private formatDingtalkMessage(card: ReminderTemplate): object {
    const color = card.overdueLevel === 'critical' ? 'red' : card.overdueLevel === 'warning' ? 'orange' : 'green';

    return {
      msgtype: 'markdown',
      markdown: {
        title: card.title,
        text: `### ${card.title}\n\n` +
          `**会签申请**: ${card.requestTitle}\n\n` +
          `**当前节点**: ${card.nodeName}\n\n` +
          `**负责人**: ${card.assignee}\n\n` +
          `**部门**: ${card.department}\n\n` +
          `**等待时间**: ${card.waitingTime}\n\n` +
          `**超时等级**: ${card.overdueLevel === 'critical' ? '🔴 严重超时' : card.overdueLevel === 'warning' ? '🟠 超时' : '🟢 正常'}\n\n` +
          `**建议操作**: ${card.suggestedAction}`,
      },
    };
  }

  /**
   * 打印模式（返回可打印内容）
   */
  private fallbackToPrint(reminderId: string, card: ReminderTemplate): any {
    const printContent = this.generatePrintContent(card);

    return {
      sent: true,
      channel: 'print',
      reminderId,
      printContent,
      message: '可打印催办单内容已生成',
    };
  }

  /**
   * 生成打印内容
   */
  private generatePrintContent(card: ReminderTemplate): string {
    const lines = [
      '═'.repeat(50),
      '',
      `           催 办 通 知 单`,
      '',
      '─'.repeat(50),
      '',
      `会签申请：${card.requestTitle}`,
      `当前节点：${card.nodeName}`,
      `负责人：${card.assignee}`,
      `部门：${card.department}`,
      `等待时间：${card.waitingTime}`,
      `超时等级：${card.overdueLevel === 'critical' ? '严重超时' : card.overdueLevel === 'warning' ? '超时' : '正常'}`,
      `紧急程度：${card.priority === 'urgent' ? '紧急' : card.priority === 'high' ? '高' : '普通'}`,
      '',
      '─'.repeat(50),
      '',
      `建议操作：${card.suggestedAction}`,
      '',
      '─'.repeat(50),
      '',
      `打印时间：${new Date().toLocaleString('zh-CN')}`,
      `查看详情：${card.requestUrl}`,
      '',
      '═'.repeat(50),
    ];

    return lines.join('\n');
  }

  /**
   * 从环境变量读取配置
   */
  private getConfig(): { wechatWebhookUrl?: string; dingtalkWebhookUrl?: string } {
    return {
      wechatWebhookUrl: process.env.WECHAT_WEBHOOK_URL,
      dingtalkWebhookUrl: process.env.DINGTALK_WEBHOOK_URL,
    };
  }
}

/**
 * 创建催办记录
 */
function createReminderRecord(
  requestId: string,
  nodeId: string,
  reminderType: 'normal' | 'urgent' | 'critical'
): ReminderRecord {
  const record: ReminderRecord = {
    id: uuidv4(),
    requestId,
    nodeId,
    reminderType,
    createdAt: new Date().toISOString(),
  };

  reminderRecords.set(record.id, record);
  return record;
}

/**
 * 验证会签申请和节点的存在性
 */
function validateRequestAndNode(
  requestId: string,
  nodeId: string
): { valid: boolean; request?: ReturnType<typeof storage.getRequestById>; node?: ReturnType<typeof Array.prototype.find> } {
  const request = storage.getRequestById(requestId);

  if (!request) {
    return { valid: false };
  }

  const node = request.nodes.find(n => n.id === nodeId);

  if (!node) {
    return { valid: false };
  }

  return { valid: true, request, node };
}

/**
 * 保存催办记录
 */
function saveReminderRecord(record: ReminderRecord): void {
  reminderRecords.set(record.id, record);
}

/**
 * 返回催办卡片
 */
function returnReminderCard(
  signRequest: ReturnType<typeof storage.getRequestById>,
  node: ReturnType<typeof Array.prototype.find>
) {
  if (!signRequest || !node) {
    return null;
  }
  return buildReminderCard(signRequest, node);
}

export default router;