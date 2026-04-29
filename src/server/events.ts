/**
 * WebSocket 事件类型定义
 */

import { SignRequest, SignNode, ReminderTemplate } from '../shared/types.js';

/**
 * WebSocket 事件名称枚举
 */
export enum WebSocketEvent {
  /** 会签申请更新 */
  SignRequestUpdated = 'sign_request:updated',
  /** 会签申请创建 */
  SignRequestCreated = 'sign_request:created',
  /** 会签申请删除 */
  SignRequestDeleted = 'sign_request:deleted',
  /** 节点状态变更 */
  NodeStatusChanged = 'node:status_changed',
  /** 新催办生成 */
  NewReminder = 'reminder:new',
  /** 统计更新 */
  StatsUpdated = 'stats:updated',
  /** 连接成功 */
  Connected = 'connected',
  /** 心跳 */
  Heartbeat = 'heartbeat',
}

/**
 * 会签申请更新事件数据
 */
export interface SignRequestUpdatedEvent {
  event: WebSocketEvent.SignRequestUpdated;
  data: {
    request: SignRequest;
    previousStatus?: string;
    currentStatus: string;
    updatedAt: string;
  };
}

/**
 * 会签申请创建事件数据
 */
export interface SignRequestCreatedEvent {
  event: WebSocketEvent.SignRequestCreated;
  data: {
    request: SignRequest;
    createdAt: string;
  };
}

/**
 * 会签申请删除事件数据
 */
export interface SignRequestDeletedEvent {
  event: WebSocketEvent.SignRequestDeleted;
  data: {
    requestId: string;
    deletedAt: string;
  };
}

/**
 * 节点状态变更事件数据
 */
export interface NodeStatusChangedEvent {
  event: WebSocketEvent.NodeStatusChanged;
  data: {
    requestId: string;
    node: SignNode;
    previousStatus: string;
    currentStatus: string;
    changedAt: string;
  };
}

/**
 * 新催办生成事件数据
 */
export interface NewReminderEvent {
  event: WebSocketEvent.NewReminder;
  data: {
    requestId: string;
    nodeId: string;
    reminder: ReminderTemplate;
    createdAt: string;
  };
}

/**
 * 统计更新事件数据
 */
export interface StatsUpdatedEvent {
  event: WebSocketEvent.StatsUpdated;
  data: {
    summary: {
      totalCount: number;
      overdueNodeCount: number;
      inProgressCount: number;
      completedToday: number;
    };
    updatedAt: string;
  };
}

/**
 * 连接成功事件数据
 */
export interface ConnectedEvent {
  event: WebSocketEvent.Connected;
  data: {
    clientId: string;
    connectedAt: string;
    message: string;
  };
}

/**
 * 心跳事件数据
 */
export interface HeartbeatEvent {
  event: WebSocketEvent.Heartbeat;
  data: {
    timestamp: string;
  };
}

/**
 * 所有 WebSocket 事件数据的联合类型
 */
export type WebSocketEventData =
  | SignRequestUpdatedEvent
  | SignRequestCreatedEvent
  | SignRequestDeletedEvent
  | NodeStatusChangedEvent
  | NewReminderEvent
  | StatsUpdatedEvent
  | ConnectedEvent
  | HeartbeatEvent;

/**
 * 客户端订阅的事件类型
 */
export type ClientSubscriptionEvent = WebSocketEvent | '*';
