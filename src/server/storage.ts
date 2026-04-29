import fs from 'fs';
import path from 'path';
import { SignRequest, SignNode, NodeStatus } from '../shared/types';
import {
  getEngineEventEmitter,
  EngineEvent,
  calculateRequestStatus,
  calculateAndEmitRequestStatus,
  emitNodeStatusChange,
} from './engine';

/**
 * 数据存储服务
 * 负责 JSON 文件读写和内存缓存
 */
export class StorageService {
  private cache: Map<string, SignRequest> = new Map();
  private dataFilePath: string;
  private initialized: boolean = false;

  constructor(dataDir: string = './data') {
    this.dataFilePath = path.join(dataDir, 'signrequests.json');
  }

  /**
   * 初始化：确保数据文件存在
   */
  private ensureDataFile(): void {
    const dir = path.dirname(this.dataFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.dataFilePath)) {
      fs.writeFileSync(this.dataFilePath, JSON.stringify([], null, 2), 'utf-8');
    }
  }

  /**
   * 从文件加载所有会签申请
   */
  private loadFromFile(): SignRequest[] {
    try {
      this.ensureDataFile();
      const data = fs.readFileSync(this.dataFilePath, 'utf-8');
      return JSON.parse(data) as SignRequest[];
    } catch (error) {
      console.error('[Storage] Failed to load from file:', error);
      return [];
    }
  }

  /**
   * 保存所有会签申请到文件
   */
  private saveToFile(requests: SignRequest[]): void {
    try {
      this.ensureDataFile();
      fs.writeFileSync(this.dataFilePath, JSON.stringify(requests, null, 2), 'utf-8');
    } catch (error) {
      console.error('[Storage] Failed to save to file:', error);
      throw error;
    }
  }

  /**
   * 加载所有会签申请（带缓存）
   */
  loadSignRequests(): SignRequest[] {
    if (!this.initialized) {
      const requests = this.loadFromFile();
      this.cache.clear();
      requests.forEach(req => this.cache.set(req.id, req));
      this.initialized = true;
    }
    return Array.from(this.cache.values());
  }

  /**
   * 保存所有会签申请
   */
  saveSignRequests(requests: SignRequest[]): void {
    this.cache.clear();
    requests.forEach(req => this.cache.set(req.id, req));
    this.saveToFile(requests);
  }

  /**
   * 根据ID获取会签申请
   */
  getRequestById(id: string): SignRequest | undefined {
    if (!this.initialized) {
      this.loadSignRequests();
    }
    return this.cache.get(id);
  }

  /**
   * 根据申请ID和节点ID获取节点
   */
  getNodeById(requestId: string, nodeId: string): SignNode | undefined {
    const request = this.getRequestById(requestId);
    if (!request) return undefined;
    return request.nodes.find(node => node.id === nodeId);
  }

  /**
   * 更新节点状态
   */
  updateNodeStatus(requestId: string, nodeId: string, status: NodeStatus, completedAt?: string): SignNode | undefined {
    const request = this.getRequestById(requestId);
    if (!request) return undefined;

    const node = request.nodes.find(n => n.id === nodeId);
    if (!node) return undefined;

    // 保存之前的状态用于事件发射
    const previousStatus = node.status;
    const previousRequestStatus = request.status;

    // 更新节点状态
    node.status = status;
    if (completedAt) {
      node.completedAt = completedAt;
    }

    // 更新时间戳
    request.updatedAt = new Date().toISOString();

    // 重新计算申请状态
    const eventEmitter = getEngineEventEmitter();
    const newStatus = calculateRequestStatus(request);

    // 如果申请状态发生变化，发射事件
    if (previousRequestStatus !== newStatus) {
      eventEmitter.emit(EngineEvent.SignRequestUpdated, {
        type: EngineEvent.SignRequestUpdated,
        request,
        previousStatus: previousRequestStatus,
      });
    }

    // 发射节点状态变更事件
    emitNodeStatusChange(requestId, node, previousStatus);

    // 保存更新
    const requests = this.loadSignRequests();
    const index = requests.findIndex(r => r.id === requestId);
    if (index !== -1) {
      requests[index] = request;
      this.saveSignRequests(requests);
    }

    return node;
  }

  /**
   * 重新计算会签申请状态
   */
  private recalculateRequestStatus(request: SignRequest): void {
    const hasCompleted = request.nodes.some(n => n.status === NodeStatus.Completed);
    const hasActive = request.nodes.some(n => n.status === NodeStatus.Active || n.status === NodeStatus.Waiting);
    const allSkippedOrCompleted = request.nodes.every(n =>
      n.status === NodeStatus.Completed || n.status === NodeStatus.Skipped
    );

    if (allSkippedOrCompleted) {
      request.status = 'completed' as any;
    } else if (hasCompleted || hasActive) {
      request.status = 'in_progress' as any;
    }
  }

  /**
   * 添加新的会签申请
   */
  addSignRequest(request: SignRequest): void {
    const requests = this.loadSignRequests();
    requests.push(request);
    this.saveSignRequests(requests);

    // 发射新增事件
    const eventEmitter = getEngineEventEmitter();
    eventEmitter.emit(EngineEvent.SignRequestUpdated, {
      type: EngineEvent.SignRequestUpdated,
      request,
    });
  }

  /**
   * 删除会签申请
   */
  deleteSignRequest(id: string): boolean {
    const requests = this.loadSignRequests();
    const index = requests.findIndex(r => r.id === id);
    if (index === -1) return false;

    const deletedRequest = requests[index];
    requests.splice(index, 1);
    this.saveSignRequests(requests);

    // 发射删除事件（通过 SignRequestUpdated 携带删除标记）
    const eventEmitter = getEngineEventEmitter();
    eventEmitter.emit(EngineEvent.SignRequestUpdated, {
      type: EngineEvent.SignRequestUpdated,
      request: { ...deletedRequest, status: 'deleted' as any },
    });

    return true;
  }

  /**
   * 获取所有超时节点
   */
  getAllOverdueNodes(): Array<{ request: SignRequest; node: SignNode }> {
    const requests = this.loadSignRequests();
    const overdueNodes: Array<{ request: SignRequest; node: SignNode }> = [];

    for (const request of requests) {
      for (const node of request.nodes) {
        if (node.status === NodeStatus.Overdue || node.status === NodeStatus.Waiting) {
          const enteredAt = new Date(node.enteredAt);
          const now = new Date();
          const waitingMinutes = (now.getTime() - enteredAt.getTime()) / (1000 * 60);
          if (waitingMinutes > node.expectedDuration) {
            overdueNodes.push({ request, node });
          }
        }
      }
    }

    return overdueNodes;
  }

  /**
   * 清除缓存（强制重新从文件加载）
   */
  clearCache(): void {
    this.initialized = false;
    this.cache.clear();
  }
}

// 导出单例
let storageInstance: StorageService | null = null;

export function getStorageService(dataDir?: string): StorageService {
  if (!storageInstance) {
    storageInstance = new StorageService(dataDir);
  }
  return storageInstance;
}