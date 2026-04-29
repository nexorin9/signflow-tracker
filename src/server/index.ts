/**
 * Express API 服务器入口
 * 多部门会签进度催办透视墙 - API 服务
 */

import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createServer, Server } from 'http';
import { initializeWebSocketServer, getWebSocketServer } from './websocket.js';
import { getEngineEventEmitter, EngineEvent, EngineEventData } from './engine.js';
import { SignRequest, SignNode } from '../shared/types.js';
import signRequestsRouter from './routes/signrequests.js';
import nodesRouter from './routes/nodes.js';
import statsRouter from './routes/stats.js';
import remindersRouter from './routes/reminders.js';

// 端口配置
const PORT = parseInt(process.env.PORT || '3000', 10);
const WS_PORT = parseInt(process.env.WS_PORT || '4000', 10);

/**
 * 创建 Express 应用
 */
function createApp(): Express {
  const app = express();

  // 安全中间件
  app.use(helmet());

  // CORS 配置
  app.use(cors({
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }));

  // JSON 解析中间件
  app.use(express.json());

  // 请求日志中间件
  app.use(requestLogger);

  // 健康检查端点
  app.get('/health', (req: Request, res: Response) => {
    const wsServer = getWebSocketServer();
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      websocket: {
        connectedClients: wsServer.getConnectionCount(),
      },
    });
  });

  // API 路由
  app.use('/api/signrequests', signRequestsRouter);
  app.use('/api/nodes', nodesRouter);
  app.use('/api/stats', statsRouter);
  app.use('/api/reminders', remindersRouter);

  // 404 处理
  app.use((req: Request, res: Response) => {
    res.status(404).json({
      error: 'Not Found',
      message: `Route ${req.method} ${req.path} not found`,
      timestamp: new Date().toISOString(),
    });
  });

  // 错误处理中间件
  app.use(errorHandler);

  return app;
}

/**
 * 请求日志中间件
 */
function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();

  // 请求开始时记录
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path} - Start`);

  // 响应结束时记录
  res.on('finish', () => {
    const duration = Date.now() - start;
    const logMessage = `[${new Date().toISOString()}] ${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`;

    if (res.statusCode >= 400) {
      console.error(logMessage);
    } else {
      console.log(logMessage);
    }
  });

  next();
}

/**
 * 错误处理中间件
 */
function errorHandler(err: Error, req: Request, res: Response, next: NextFunction): void {
  console.error(`[ERROR] ${err.message}`, {
    stack: err.stack,
    path: req.path,
    method: req.method,
    body: req.body,
  });

  // 区分错误类型
  if (err.name === 'ValidationError') {
    res.status(400).json({
      error: 'Validation Error',
      message: err.message,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  if (err.name === 'NotFoundError') {
    res.status(404).json({
      error: 'Not Found',
      message: err.message,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  // 默认服务器错误
  res.status(500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'production' ? '服务器内部错误' : err.message,
    timestamp: new Date().toISOString(),
  });
}

/**
 * 配置 WebSocket 升级处理
 * 注意：当前 WebSocket 服务器独立运行在端口 4000，
 * 此函数用于在需要时将 WebSocket 集成到主服务器
 */
function setupWebSocketUpgrade(server: Server): void {
  // WebSocket 服务器当前独立运行在端口 4000
  // 如需集成到主服务器，可在此处处理 WebSocket 升级请求
  // 当前实现：WebSocket 和 HTTP 分别运行在不同端口

  console.log('[WebSocket] WebSocket server runs independently on port', WS_PORT);
}

/**
 * 初始化引擎事件监听
 */
function initializeEngineEventListeners(): void {
  const eventEmitter = getEngineEventEmitter();
  const wsServer = getWebSocketServer();

  eventEmitter.subscribe((event, data: EngineEventData) => {
    switch (event) {
      case EngineEvent.SignRequestUpdated: {
        const eventData = data as { type: EngineEvent.SignRequestUpdated; request: SignRequest; previousStatus?: string };
        wsServer.broadcastSignRequestUpdate(eventData.request, eventData.previousStatus);
        break;
      }
      case EngineEvent.NodeStatusChanged: {
        const eventData = data as { type: EngineEvent.NodeStatusChanged; requestId: string; node: SignNode; previousStatus: string };
        wsServer.broadcastNodeStatusChange(eventData.requestId, eventData.node, eventData.previousStatus);
        break;
      }
      case EngineEvent.OverdueNodeDetected: {
        const eventData = data as { type: EngineEvent.OverdueNodeDetected; request: SignRequest; node: SignNode };
        console.log(`[Engine] Overdue node detected: ${eventData.node.name} in request ${eventData.request.id}`);
        break;
      }
    }
  });

  console.log('[Engine] Event listeners initialized');
}

/**
 * 优雅关闭处理
 */
function setupGracefulShutdown(server: Server): void {
  const shutdown = (signal: string) => {
    console.log(`\n[SHUTDOWN] Received ${signal}, starting graceful shutdown...`);

    // 停止接受新连接
    server.close(() => {
      console.log('[SHUTDOWN] HTTP server closed');
    });

    // 关闭 WebSocket 服务器
    const wsServer = getWebSocketServer();
    wsServer.close();

    // 强制退出（给 10 秒的宽限）
    setTimeout(() => {
      console.log('[SHUTDOWN] Forcing exit');
      process.exit(0);
    }, 10000);

    // 如果 10 秒内没有退出，手动退出
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // 捕获未处理的 Promise 拒绝
  process.on('unhandledRejection', (reason, promise) => {
    console.error('[ERROR] Unhandled Rejection at:', promise, 'reason:', reason);
  });

  // 捕获未处理的异常
  process.on('uncaughtException', (error) => {
    console.error('[ERROR] Uncaught Exception:', error);
    shutdown('uncaughtException');
  });
}

/**
 * 启动服务器
 */
async function startServer(): Promise<void> {
  try {
    // 创建 Express 应用
    const app = createApp();

    // 创建 HTTP 服务器
    const server = createServer(app);

    // 配置 WebSocket 升级处理
    setupWebSocketUpgrade(server);

    // 初始化引擎事件监听
    initializeEngineEventListeners();

    // 启动监听
    server.listen(PORT, () => {
      console.log(`[SERVER] API server running on http://localhost:${PORT}`);
      console.log(`[SERVER] WebSocket server running on ws://localhost:${WS_PORT}`);
      console.log(`[SERVER] Health check: http://localhost:${PORT}/health`);
      console.log('[SERVER] Press Ctrl+C to stop');
    });

    // 设置优雅关闭
    setupGracefulShutdown(server);

  } catch (error) {
    console.error('[SERVER] Failed to start server:', error);
    process.exit(1);
  }
}

// 启动服务器
startServer();

export { createApp, startServer };
