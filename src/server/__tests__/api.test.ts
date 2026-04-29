/**
 * API 集成测试
 * 测试所有 REST API 端点
 */

import request from 'supertest';
import express from 'express';
import signrequestRoutes from '../routes/signrequests';
import nodesRoutes from '../routes/nodes';
import statsRoutes from '../routes/stats';
import remindersRoutes from '../routes/reminders';
import cors from 'cors';
import helmet from 'helmet';
import { SignStatus, NodeStatus } from '../../shared/types';

// 创建测试 app
function createTestApp() {
  const app = express();
  app.use(cors());
  app.use(helmet());
  app.use(express.json());

  // 挂载路由
  app.use('/api/signrequests', signrequestRoutes);
  app.use('/api/nodes', nodesRoutes);
  app.use('/api/stats', statsRoutes);
  app.use('/api/reminders', remindersRoutes);

  // 健康检查
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  return app;
}

describe('API 集成测试', () => {
  let app: express.Application;

  beforeAll(() => {
    app = createTestApp();
  });

  describe('GET /health', () => {
    it('应该返回健康状态', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.body.status).toBe('ok');
      expect(response.body).toHaveProperty('timestamp');
    });
  });

  describe('GET /api/signrequests', () => {
    it('应该返回会签申请列表（分页结构）', async () => {
      const response = await request(app)
        .get('/api/signrequests')
        .expect(200);

      expect(response.body).toHaveProperty('data');
      expect(response.body).toHaveProperty('total');
      expect(response.body).toHaveProperty('page');
      expect(response.body).toHaveProperty('pageSize');
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('应该支持分页参数', async () => {
      const response = await request(app)
        .get('/api/signrequests')
        .query({ page: '1', pageSize: '5' })
        .expect(200);

      // API 将查询参数作为字符串返回
      expect(Number(response.body.page)).toBe(1);
      expect(Number(response.body.pageSize)).toBe(5);
    });
  });

  describe('GET /api/nodes/overdue', () => {
    it('应该返回超时节点统计结构', async () => {
      const response = await request(app)
        .get('/api/nodes/overdue')
        .expect(200);

      expect(response.body).toHaveProperty('nodes');
      expect(response.body).toHaveProperty('stats');
      expect(Array.isArray(response.body.nodes)).toBe(true);
    });
  });

  describe('GET /api/stats/summary', () => {
    it('应该返回统计摘要', async () => {
      const response = await request(app)
        .get('/api/stats/summary')
        .expect(200);

      expect(response.body).toHaveProperty('totalCount');
      expect(response.body).toHaveProperty('statusDistribution');
      expect(response.body).toHaveProperty('overdueNodeCount');
      expect(response.body).toHaveProperty('overdueRate');
    });

    it('状态分布应该包含所有状态', async () => {
      const response = await request(app)
        .get('/api/stats/summary')
        .expect(200);

      const dist = response.body.statusDistribution;
      expect(dist).toHaveProperty(SignStatus.Pending);
      expect(dist).toHaveProperty(SignStatus.InProgress);
      expect(dist).toHaveProperty(SignStatus.Completed);
      expect(dist).toHaveProperty(SignStatus.Cancelled);
    });
  });

  describe('POST /api/reminders', () => {
    it('应该验证必填参数', async () => {
      await request(app)
        .post('/api/reminders')
        .send({})
        .expect(400);
    });

    it('应该验证催办类型', async () => {
      await request(app)
        .post('/api/reminders')
        .send({ requestId: 'test', nodeId: 'test', reminderType: 'invalid' })
        .expect(400);
    });

    it('应该对不存在的会签申请返回 404', async () => {
      await request(app)
        .post('/api/reminders')
        .send({ requestId: 'non_existent_id', nodeId: 'node_1' })
        .expect(404);
    });
  });

  describe('POST /api/reminders/send', () => {
    it('应该验证必填参数 reminderId', async () => {
      await request(app)
        .post('/api/reminders/send')
        .send({ channel: 'print' })
        .expect(400);
    });

    it('应该对不存在的催办记录返回 404', async () => {
      await request(app)
        .post('/api/reminders/send')
        .send({ reminderId: 'non_existent_id', channel: 'print' })
        .expect(404);
    });

    it('应该验证推送渠道', async () => {
      await request(app)
        .post('/api/reminders/send')
        .send({ reminderId: 'some_id', channel: 'invalid' })
        .expect(400);
    });
  });

  describe('API 响应格式一致性', () => {
    it('错误响应应该包含 error 字段', async () => {
      const response = await request(app)
        .get('/api/signrequests/non_existent_id')
        .expect(404);

      expect(response.body).toHaveProperty('error');
    });

    it('成功响应状态码应该是 2xx', async () => {
      const response = await request(app)
        .get('/api/signrequests')
        .expect(200);

      expect(response.status).toBeGreaterThanOrEqual(200);
      expect(response.status).toBeLessThan(300);
    });
  });
});