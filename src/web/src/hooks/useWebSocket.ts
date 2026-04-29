/**
 * WebSocket 实时连接 Hook
 * 保持与服务器的实时连接，支持重连和事件订阅
 */

import { useEffect, useCallback, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';

// WebSocket 事件名称（与后端 events.ts 保持一致）
const WebSocketEvent = {
  SignRequestUpdated: 'sign_request:updated',
  SignRequestCreated: 'sign_request:created',
  SignRequestDeleted: 'sign_request:deleted',
  NodeStatusChanged: 'node:status_changed',
  NewReminder: 'reminder:new',
  StatsUpdated: 'stats:updated',
  Connected: 'connected',
  Heartbeat: 'heartbeat',
} as const;

type WebSocketEventType = typeof WebSocketEvent[keyof typeof WebSocketEvent];

// 类型定义（简化版，避免依赖后端类型）
interface SignRequest {
  id: string;
  title: string;
  applicant: string;
  department: string;
  createdAt: string;
  updatedAt: string;
  nodes: SignNode[];
  status: string;
  priority: string;
}

interface SignNode {
  id: string;
  name: string;
  type: string;
  typeName: string;
  assignee: string;
  department: string;
  status: string;
  enteredAt: string;
  completedAt?: string;
  expectedDuration: number;
  actualDuration?: number;
  comment?: string;
}

// WebSocket 服务器地址
const WS_URL = (import.meta.env.VITE_WS_URL as string) || 'ws://localhost:4000';

// 重连配置
const INITIAL_RECONNECT_DELAY = 1000;
const MAX_RECONNECT_DELAY = 30000;
const RECONNECT_MULTIPLIER = 2;

// 心跳配置
const HEARTBEAT_INTERVAL = 15000;
const PONG_TIMEOUT = 5000;

export interface WebSocketMessage {
  event: string;
  data: unknown;
}

export interface UseWebSocketReturn {
  isConnected: boolean;
  reconnect: () => void;
}

export interface SignRequestUpdateData {
  request: SignRequest;
  previousStatus?: string;
  currentStatus: string;
  updatedAt: string;
}

/**
 * 事件处理器类型
 */
type EventHandler = (data: unknown) => void;

/**
 * useWebSocket Hook
 * 管理 WebSocket 连接、重连和事件订阅
 */
export function useWebSocket(): UseWebSocketReturn {
  const { connectionStatus, setConnectionStatus } = useAppStore();
  const wsRef = useRef<WebSocket | null>(null);
  const handlersRef = useRef<Map<string, Set<EventHandler>>>(new Map());
  const reconnectAttemptRef = useRef(0);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const heartbeatIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const pongTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 判断是否已连接
  const isConnected = connectionStatus === 'connected';

  /**
   * 发送消息到服务器
   */
  const sendMessage = useCallback((message: { type: string; payload?: unknown }) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  }, []);

  /**
   * 订阅事件
   */
  const subscribe = useCallback((event: string, handler: EventHandler) => {
    if (!handlersRef.current.has(event)) {
      handlersRef.current.set(event, new Set());
    }
    handlersRef.current.get(event)!.add(handler);

    // 如果已连接，发送订阅请求
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      sendMessage({ type: 'subscribe', payload: [event] });
    }
  }, [sendMessage]);

  /**
   * 取消订阅
   */
  const unsubscribe = useCallback((event: string, handler?: EventHandler) => {
    const handlers = handlersRef.current.get(event);
    if (handlers) {
      if (handler) {
        handlers.delete(handler);
      } else {
        handlers.clear();
      }
      // 如果不再订阅该事件，通知服务器
      if (handlers.size === 0) {
        sendMessage({ type: 'unsubscribe', payload: [event] });
      }
    }
  }, [sendMessage]);

  /**
   * 处理接收到的消息
   */
  const handleMessage = useCallback((event: MessageEvent) => {
    try {
      const message: WebSocketMessage = JSON.parse(event.data);

      // 根据事件类型调用相应的处理器
      const handlers = handlersRef.current.get(message.event);
      if (handlers) {
        handlers.forEach((handler) => {
          try {
            handler(message.data);
          } catch (error) {
            console.error(`[WebSocket] Handler error for event ${message.event}:`, error);
          }
        });
      }

      // 处理心跳响应
      if (message.event === WebSocketEvent.Heartbeat) {
        if (pongTimeoutRef.current) {
          clearTimeout(pongTimeoutRef.current);
        }
      }

      // 更新连接状态
      if (message.event === WebSocketEvent.Connected) {
        setConnectionStatus('connected');
        reconnectAttemptRef.current = 0;
      }
    } catch (error) {
      console.error('[WebSocket] Failed to parse message:', error);
    }
  }, [setConnectionStatus]);

  /**
   * 连接 WebSocket
   */
  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    try {
      setConnectionStatus('reconnecting');
      const ws = new WebSocket(WS_URL);

      ws.onopen = () => {
        console.log('[WebSocket] Connected to', WS_URL);
        setConnectionStatus('connected');
        reconnectAttemptRef.current = 0;

        // 发送心跳
        startHeartbeat();

        // 恢复之前的订阅
        handlersRef.current.forEach((_, event) => {
          sendMessage({ type: 'subscribe', payload: [event] });
        });
      };

      ws.onmessage = handleMessage;

      ws.onclose = (event) => {
        console.log('[WebSocket] Connection closed:', event.code, event.reason);
        stopHeartbeat();
        wsRef.current = null;

        // 不是主动关闭，尝试重连
        if (!event.wasClean) {
          scheduleReconnect();
        } else {
          setConnectionStatus('disconnected');
        }
      };

      ws.onerror = (error) => {
        console.error('[WebSocket] Error:', error);
      };

      wsRef.current = ws;
    } catch (error) {
      console.error('[WebSocket] Failed to connect:', error);
      scheduleReconnect();
    }
  }, [handleMessage, sendMessage, setConnectionStatus]);

  /**
   * 断开连接
   */
  const disconnect = useCallback(() => {
    stopHeartbeat();

    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    reconnectAttemptRef.current = 0;

    if (wsRef.current) {
      wsRef.current.close(1000, 'Client disconnect');
      wsRef.current = null;
    }

    setConnectionStatus('disconnected');
  }, [setConnectionStatus]);

  /**
   * 启动心跳
   */
  const startHeartbeat = useCallback(() => {
    stopHeartbeat();

    heartbeatIntervalRef.current = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        sendMessage({ type: 'ping' });

        // 设置 Pong 超时
        pongTimeoutRef.current = setTimeout(() => {
          console.warn('[WebSocket] Pong timeout, reconnecting...');
          wsRef.current?.close();
        }, PONG_TIMEOUT);
      }
    }, HEARTBEAT_INTERVAL);
  }, [sendMessage]);

  /**
   * 停止心跳
   */
  const stopHeartbeat = useCallback(() => {
    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
      heartbeatIntervalRef.current = null;
    }
    if (pongTimeoutRef.current) {
      clearTimeout(pongTimeoutRef.current);
      pongTimeoutRef.current = null;
    }
  }, []);

  /**
   * 安排重连
   */
  const scheduleReconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      return;
    }

    setConnectionStatus('reconnecting');

    // 计算延迟（指数退避）
    const delay = Math.min(
      INITIAL_RECONNECT_DELAY * Math.pow(RECONNECT_MULTIPLIER, reconnectAttemptRef.current),
      MAX_RECONNECT_DELAY
    );

    console.log(`[WebSocket] Reconnecting in ${delay}ms (attempt ${reconnectAttemptRef.current + 1})`);

    reconnectTimeoutRef.current = setTimeout(() => {
      reconnectTimeoutRef.current = null;
      reconnectAttemptRef.current++;
      connect();
    }, delay);
  }, [connect]);

  /**
   * 主动重连
   */
  const reconnect = useCallback(() => {
    console.log('[WebSocket] Manual reconnect');
    reconnectAttemptRef.current = 0;
    disconnect();
    connect();
  }, [connect, disconnect]);

  // 组件挂载时自动连接
  useEffect(() => {
    connect();

    // 组件卸载时断开连接
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  return {
    isConnected,
    reconnect,
  };
}

/**
 * useSignRequestUpdates Hook
 * 监听会签申请更新事件
 */
export function useSignRequestUpdates(
  onUpdate?: (data: SignRequestUpdateData) => void,
  onCreated?: (request: SignRequest) => void,
  onDeleted?: (requestId: string) => void
) {
  const { subscribe, unsubscribe, isConnected } = useWebSocket();
  const onUpdateRef = useRef(onUpdate);
  const onCreatedRef = useRef(onCreated);
  const onDeletedRef = useRef(onDeleted);

  // 保持引用最新
  useEffect(() => {
    onUpdateRef.current = onUpdate;
    onCreatedRef.current = onCreated;
    onDeletedRef.current = onDeleted;
  }, [onUpdate, onCreated, onDeleted]);

  useEffect(() => {
    if (!isConnected) return;

    // 订阅会签申请更新事件
    subscribe(WebSocketEvent.SignRequestUpdated, (data) => {
      onUpdateRef.current?.(data as SignRequestUpdateData);
    });

    subscribe(WebSocketEvent.SignRequestCreated, (data) => {
      const eventData = data as { request: SignRequest; createdAt: string };
      onCreatedRef.current?.(eventData.request);
    });

    subscribe(WebSocketEvent.SignRequestDeleted, (data) => {
      const eventData = data as { requestId: string; deletedAt: string };
      onDeletedRef.current?.(eventData.requestId);
    });

    // 取消订阅
    return () => {
      unsubscribe(WebSocketEvent.SignRequestUpdated);
      unsubscribe(WebSocketEvent.SignRequestCreated);
      unsubscribe(WebSocketEvent.SignRequestDeleted);
    };
  }, [isConnected, subscribe, unsubscribe]);
}

/**
 * useOverdueNodesUpdates Hook
 * 监听超时节点更新事件
 */
export function useOverdueNodesUpdates(onUpdate?: (data: unknown) => void) {
  const { subscribe, unsubscribe, isConnected } = useWebSocket();
  const onUpdateRef = useRef(onUpdate);

  useEffect(() => {
    onUpdateRef.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    if (!isConnected) return;

    subscribe(WebSocketEvent.StatsUpdated, (data) => {
      onUpdateRef.current?.(data);
    });

    return () => {
      unsubscribe(WebSocketEvent.StatsUpdated);
    };
  }, [isConnected, subscribe, unsubscribe]);
}

export default useWebSocket;