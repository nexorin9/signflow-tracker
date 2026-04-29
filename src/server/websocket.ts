/**
 * WebSocket 实时推送服务器
 * 客户端可订阅会签状态变更推送
 */

import { WebSocketServer, WebSocket } from 'ws';
import { URL } from 'url';
import {
  WebSocketEvent,
  WebSocketEventData,
  ClientSubscriptionEvent,
} from './events.js';
import { SignRequest, SignNode, ReminderTemplate } from '../shared/types.js';

// 客户端信息接口
interface ClientInfo {
  id: string;
  socket: WebSocket;
  subscriptions: Set<ClientSubscriptionEvent>;
  connectedAt: Date;
  lastHeartbeat: Date;
}

// 全局客户端 ID 计数器
let clientIdCounter = 0;

/**
 * WebSocket 服务器类
 */
export class WebSocketServerManager {
  private wss: WebSocketServer | null = null;
  private clients: Map<string, ClientInfo> = new Map();
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private port: number;

  constructor(port: number = 4000) {
    this.port = port;
  }

  /**
   * 初始化 WebSocket 服务器
   */
  initialize(): void {
    if (this.wss) {
      console.log('[WebSocket] Server already initialized');
      return;
    }

    this.wss = new WebSocketServer({ port: this.port });

    this.wss.on('connection', (socket, request) => {
      const clientId = `client_${++clientIdCounter}`;
      const clientInfo: ClientInfo = {
        id: clientId,
        socket,
        subscriptions: new Set([WebSocketEvent.SignRequestUpdated]), // 默认订阅
        connectedAt: new Date(),
        lastHeartbeat: new Date(),
      };

      this.clients.set(clientId, clientInfo);
      console.log(`[WebSocket] Client connected: ${clientId}, total: ${this.clients.size}`);

      // 发送连接成功事件
      this.sendToClient(clientId, {
        event: WebSocketEvent.Connected,
        data: {
          clientId,
          connectedAt: new Date().toISOString(),
          message: 'WebSocket 连接成功',
        },
      });

      // 处理消息
      socket.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleMessage(clientId, message);
        } catch (error) {
          console.error(`[WebSocket] Failed to parse message from ${clientId}:`, error);
        }
      });

      // 处理关闭
      socket.on('close', () => {
        this.clients.delete(clientId);
        console.log(`[WebSocket] Client disconnected: ${clientId}, remaining: ${this.clients.size}`);
      });

      // 处理错误
      socket.on('error', (error) => {
        console.error(`[WebSocket] Error for client ${clientId}:`, error);
        this.clients.delete(clientId);
      });

      // 更新心跳时间
      socket.on('pong', () => {
        const client = this.clients.get(clientId);
        if (client) {
          client.lastHeartbeat = new Date();
        }
      });
    });

    this.wss.on('error', (error) => {
      console.error('[WebSocket] Server error:', error);
    });

    // 启动心跳检测
    this.startHeartbeat();

    console.log(`[WebSocket] Server initialized on port ${this.port}`);
  }

  /**
   * 处理客户端消息
   */
  private handleMessage(clientId: string, message: { type: string; payload?: unknown }): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    switch (message.type) {
      case 'subscribe':
        this.handleSubscribe(clientId, message.payload as string[]);
        break;
      case 'unsubscribe':
        this.handleUnsubscribe(clientId, message.payload as string[]);
        break;
      case 'ping':
        client.lastHeartbeat = new Date();
        this.sendToClient(clientId, {
          event: WebSocketEvent.Heartbeat,
          data: { timestamp: new Date().toISOString() },
        });
        break;
      default:
        console.log(`[WebSocket] Unknown message type from ${clientId}:`, message.type);
    }
  }

  /**
   * 处理订阅请求
   */
  private handleSubscribe(clientId: string, events: string[]): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    for (const event of events) {
      if (event === '*') {
        // 订阅所有事件
        Object.values(WebSocketEvent).forEach((e) => client.subscriptions.add(e));
      } else if (Object.values(WebSocketEvent).includes(event as WebSocketEvent)) {
        client.subscriptions.add(event as ClientSubscriptionEvent);
      }
    }

    console.log(`[WebSocket] Client ${clientId} subscribed to:`, Array.from(client.subscriptions));
  }

  /**
   * 处理取消订阅请求
   */
  private handleUnsubscribe(clientId: string, events: string[]): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    for (const event of events) {
      client.subscriptions.delete(event as ClientSubscriptionEvent);
    }

    console.log(`[WebSocket] Client ${clientId} unsubscribed from:`, Array.from(client.subscriptions));
  }

  /**
   * 启动心跳检测
   */
  private startHeartbeat(): void {
    if (this.heartbeatInterval) {
      return;
    }

    this.heartbeatInterval = setInterval(() => {
      const now = new Date();
      const timeoutClients: string[] = [];

      this.clients.forEach((client, clientId) => {
        const timeSinceLastHeartbeat = now.getTime() - client.lastHeartbeat.getTime();
        if (timeSinceLastHeartbeat > 60000) {
          // 60秒无心跳，认为连接断开
          timeoutClients.push(clientId);
          client.socket.terminate();
        } else if (client.socket.readyState === WebSocket.OPEN) {
          client.socket.ping();
        }
      });

      timeoutClients.forEach((clientId) => {
        this.clients.delete(clientId);
        console.log(`[WebSocket] Client ${clientId} heartbeat timeout`);
      });
    }, 30000); // 每30秒检测一次
  }

  /**
   * 发送消息到指定客户端
   */
  private sendToClient(clientId: string, eventData: WebSocketEventData): void {
    const client = this.clients.get(clientId);
    if (!client || client.socket.readyState !== WebSocket.OPEN) {
      return;
    }

    try {
      client.socket.send(JSON.stringify(eventData));
    } catch (error) {
      console.error(`[WebSocket] Failed to send to ${clientId}:`, error);
    }
  }

  /**
   * 广播事件到所有订阅的客户端
   */
  broadcast(event: WebSocketEvent, data: unknown): void {
    if (!this.wss) {
      console.warn('[WebSocket] Server not initialized');
      return;
    }

    const eventData = { event, data } as WebSocketEventData;

    this.clients.forEach((client, clientId) => {
      if (client.subscriptions.has(event) || client.subscriptions.has('*')) {
        this.sendToClient(clientId, eventData);
      }
    });

    console.log(`[WebSocket] Broadcast ${event} to ${this.clients.size} clients`);
  }

  /**
   * 广播会签申请更新
   */
  broadcastSignRequestUpdate(
    request: SignRequest,
    previousStatus?: string
  ): void {
    this.broadcast(WebSocketEvent.SignRequestUpdated, {
      request,
      previousStatus,
      currentStatus: request.status,
      updatedAt: new Date().toISOString(),
    });
  }

  /**
   * 广播会签申请创建
   */
  broadcastSignRequestCreated(request: SignRequest): void {
    this.broadcast(WebSocketEvent.SignRequestCreated, {
      request,
      createdAt: new Date().toISOString(),
    });
  }

  /**
   * 广播会签申请删除
   */
  broadcastSignRequestDeleted(requestId: string): void {
    this.broadcast(WebSocketEvent.SignRequestDeleted, {
      requestId,
      deletedAt: new Date().toISOString(),
    });
  }

  /**
   * 广播节点状态变更
   */
  broadcastNodeStatusChange(
    requestId: string,
    node: SignNode,
    previousStatus: string
  ): void {
    this.broadcast(WebSocketEvent.NodeStatusChanged, {
      requestId,
      node,
      previousStatus,
      currentStatus: node.status,
      changedAt: new Date().toISOString(),
    });
  }

  /**
   * 广播新催办生成
   */
  broadcastNewReminder(
    requestId: string,
    nodeId: string,
    reminder: ReminderTemplate
  ): void {
    this.broadcast(WebSocketEvent.NewReminder, {
      requestId,
      nodeId,
      reminder,
      createdAt: new Date().toISOString(),
    });
  }

  /**
   * 广播统计更新
   */
  broadcastStatsUpdate(summary: {
    totalCount: number;
    overdueNodeCount: number;
    inProgressCount: number;
    completedToday: number;
  }): void {
    this.broadcast(WebSocketEvent.StatsUpdated, {
      summary,
      updatedAt: new Date().toISOString(),
    });
  }

  /**
   * 获取当前连接数
   */
  getConnectionCount(): number {
    return this.clients.size;
  }

  /**
   * 关闭服务器
   */
  close(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }

    this.clients.forEach((client) => {
      client.socket.close();
    });
    this.clients.clear();

    if (this.wss) {
      this.wss.close();
      this.wss = null;
    }

    console.log('[WebSocket] Server closed');
  }
}

// 单例实例
let wsServerInstance: WebSocketServerManager | null = null;

/**
 * 获取 WebSocket 服务器单例
 */
export function getWebSocketServer(): WebSocketServerManager {
  if (!wsServerInstance) {
    const port = parseInt(process.env.WS_PORT || '4000', 10);
    wsServerInstance = new WebSocketServerManager(port);
  }
  return wsServerInstance;
}

/**
 * 初始化 WebSocket 服务器
 */
export function initializeWebSocketServer(): WebSocketServerManager {
  const server = getWebSocketServer();
  server.initialize();
  return server;
}
