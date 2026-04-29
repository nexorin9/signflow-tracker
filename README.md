# SignFlow Tracker - 多部门会签进度催办透视墙

## 项目简介

多部门会签进度催办透视墙 - 实时显示多部门会签申请在哪个节点卡住、谁还没签、预计超时多久，自动生成催办提醒条并推送，让医务科/医保办一眼看清+一键催办，减少人工跑腿。

## 功能特性

- **实时看板**：一眼看清所有会签申请的状态、卡点位置和等待时长
- **超时预警**：自动检测超时节点，按严重程度分级提醒（warning / critical）
- **一键催办**：点击即可生成催办提醒条，支持企业微信、钉钉推送或打印
- **统计摘要**：各状态分布、平均处理时间、超时率、部门会签量等
- **WebSocket 实时**：状态变更自动推送，无需刷新页面
- **CLI 数据生成**：模拟真实会签数据，方便测试和演示

## 看板界面预览

```
┌─────────────────────────────────────────────────────────────────┐
│  SignFlow Tracker                    [●] 已连接  [刷新]          │
├──────────┬──────────────────────────────────────────────────────┤
│          │  总会签: 19  |  进行中: 13  |  已完成: 6  |  超时率:  │
│  看板首页 │  ████████████████████████░░░░░░░░░  68%             │
│  数据统计 │                                                       │
│          │  ┌─────────────────────────────────────────────┐    │
│  ───────  │  │ [进行中] 新药入院审批 - 药剂科              │    │
│  超时节点 │  │ 申请人: 张三 | 部门: 药剂科                   │    │
│    (3)   │  │ ████████░░░░░░░░░  3/8 节点                 │    │
│          │  │ 当前节点: 医务科签字 [等待 2天3小时]         │    │
│          │  │ [催办]                                        │    │
│          │  └─────────────────────────────────────────────┘    │
│          │                                                       │
│          │  ┌─────────────────────────────────────────────┐    │
│          │  │ [进行中] 设备采购申请 - 医学工程部            │    │
│          │  │ ████████████████░░░░░░  4/10 节点            │    │
│          │  │ 当前节点: 财务处审批 ⚠️ 超时 5小时            │    │
│          │  └─────────────────────────────────────────────┘    │
└──────────┴──────────────────────────────────────────────────────┘
```

## 技术栈

- **后端**：Node.js + TypeScript + Express + WebSocket
- **前端**：React + TypeScript + Vite + Zustand + TanStack Query
- **数据**：JSON 文件存储（支持内存缓存）

## 快速开始

### 环境要求

- Node.js >= 18.0.0
- npm >= 9.0.0

### 安装依赖

```bash
npm install
```

### 生成模拟数据

```bash
npm run generate-data
```

### 启动后端服务

```bash
npm run dev:server
```

后端服务启动后运行在 http://localhost:3000

### 启动前端开发服务器

```bash
npm run dev:web
```

前端开发服务器启动后运行在 http://localhost:5173（会自动代理 /api 到后端）

### 构建生产版本

```bash
npm run build
```

构建产物：
- 后端代码：`dist/server/`
- 前端代码：`dist/web/`

### 运行测试

```bash
npm test
```

## 项目结构

```
signflow-tracker/
├── src/
│   ├── server/           # 后端服务
│   │   ├── routes/      # API 路由
│   │   │   ├── signrequests.ts  # 会签申请路由
│   │   │   ├── nodes.ts         # 节点路由
│   │   │   ├── stats.ts         # 统计路由
│   │   │   └── reminders.ts      # 催办路由
│   │   ├── engine.ts     # 状态计算引擎
│   │   ├── storage.ts   # 数据存储
│   │   ├── reminder.ts  # 催办文案生成
│   │   ├── websocket.ts # WebSocket 服务
│   │   ├── events.ts    # 事件类型定义
│   │   └── index.ts     # 服务入口
│   ├── cli/             # 命令行工具
│   │   └── generator.ts # 模拟数据生成
│   ├── shared/          # 共享类型
│   │   └── types.ts     # 数据模型定义
│   └── web/             # 前端应用
│       └── src/
│           ├── components/  # React 组件
│           ├── pages/       # 页面
│           ├── hooks/       # 自定义 Hooks
│           ├── api/        # API 客户端
│           └── store/      # Zustand 状态管理
├── data/
│   └── signrequests.json  # 会签申请数据
├── logs/                 # 日志目录
├── buymeacoffee.png      # 打赏图片
├── .env.example          # 环境变量示例
├── Dockerfile            # Docker 构建文件
└── docker-compose.yml    # Docker Compose 配置
```

## API 文档

### 健康检查

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /health | 服务健康检查 |

**响应示例：**
```json
{
  "status": "ok",
  "timestamp": "2026-04-30T10:00:00.000Z",
  "uptime": 3600
}
```

### 会签申请

#### GET /api/signrequests

获取会签申请列表

**Query 参数：**

| 参数 | 类型 | 说明 | 示例 |
|------|------|------|------|
| status | string | 按状态过滤 | `pending`, `in_progress`, `completed`, `cancelled` |
| department | string | 按部门过滤 | `医务科` |
| sortBy | string | 排序字段 | `createdAt`, `updatedAt`, `waitingTime`, `overdueLevel` |
| sortOrder | string | 排序方向 | `asc`, `desc` |
| page | number | 页码 | `1` |
| pageSize | number | 每页数量 | `10` |

**响应示例：**
```json
{
  "data": [
    {
      "id": "req-001",
      "title": "新药入院审批",
      "applicant": "张三",
      "department": "药剂科",
      "status": "in_progress",
      "createdAt": "2026-04-28T08:00:00.000Z",
      "updatedAt": "2026-04-29T10:30:00.000Z",
      "waitingTime": 180,
      "overdueLevel": "warning",
      "nextPendingNode": {
        "id": "node-003",
        "name": "医务科签字",
        "assignee": "李主任"
      }
    }
  ],
  "pagination": {
    "page": 1,
    "pageSize": 10,
    "total": 19,
    "totalPages": 2
  }
}
```

#### GET /api/signrequests/:id

获取会签申请详情

**路径参数：**

| 参数 | 说明 |
|------|------|
| id | 会签申请 ID |

**响应示例：**
```json
{
  "id": "req-001",
  "title": "新药入院审批",
  "applicant": "张三",
  "department": "药剂科",
  "status": "in_progress",
  "priority": "high",
  "createdAt": "2026-04-28T08:00:00.000Z",
  "updatedAt": "2026-04-29T10:30:00.000Z",
  "nodes": [
    {
      "id": "node-001",
      "name": "科室主任审核",
      "type": "department_director",
      "assignee": "王主任",
      "status": "completed",
      "enteredAt": "2026-04-28T08:00:00.000Z",
      "completedAt": "2026-04-28T14:30:00.000Z",
      "comment": "同意"
    },
    {
      "id": "node-002",
      "name": "医务科签字",
      "type": "medical_affairs",
      "assignee": "李主任",
      "status": "active",
      "enteredAt": "2026-04-28T14:30:00.000Z",
      "expectedDuration": 1440,
      "waitingTime": 180
    }
  ],
  "waitingTime": 180,
  "overdueLevel": "warning",
  "nextPendingNode": {...},
  "stuckReason": "节点在医务科签字环节停留超过24小时",
  "nextAction": "联系医务科李主任催促签字",
  "progress": {
    "total": 8,
    "completed": 3,
    "percentage": 37.5
  }
}
```

#### PATCH /api/signrequests/:id/nodes/:nodeId

更新节点状态

**路径参数：**

| 参数 | 说明 |
|------|------|
| id | 会签申请 ID |
| nodeId | 节点 ID |

**请求体：**

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| status | string | 是 | 新状态：`waiting`, `active`, `completed`, `skipped`, `overdue` |
| comment | string | 否 | 备注意见 |

**状态转换规则：**
- `waiting` → `active`, `skipped`
- `active` → `completed`, `skipped`, `overdue`
- `overdue` → `active`, `completed`, `skipped`
- `completed` / `skipped` → （终态，不可转换）

### 节点

#### GET /api/nodes/overdue

获取所有超时节点

**响应示例：**
```json
{
  "data": [
    {
      "id": "node-002",
      "name": "医务科签字",
      "type": "medical_affairs",
      "assignee": "李主任",
      "department": "医务科",
      "status": "overdue",
      "enteredAt": "2026-04-28T14:30:00.000Z",
      "expectedDuration": 1440,
      "actualDuration": 2880,
      "overdueLevel": "critical",
      "request": {
        "id": "req-001",
        "title": "新药入院审批",
        "applicant": "张三",
        "department": "药剂科"
      }
    }
  ],
  "stats": {
    "total": 5,
    "byLevel": {
      "critical": 2,
      "warning": 3
    },
    "averageOverdueMinutes": 2160
  }
}
```

### 催办

#### POST /api/reminders

生成催办提醒

**请求体：**

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| requestId | string | 是 | 会签申请 ID |
| nodeId | string | 是 | 节点 ID |
| type | string | 是 | 催办类型：`normal`, `urgent`, `critical` |

**响应示例：**
```json
{
  "id": "reminder-001",
  "requestId": "req-001",
  "nodeId": "node-002",
  "reminderType": "urgent",
  "createdAt": "2026-04-30T10:00:00.000Z",
  "card": {
    "title": "【紧急催办】新药入院审批",
    "requestTitle": "新药入院审批",
    "currentNode": "医务科签字",
    "assignee": "李主任",
    "department": "医务科",
    "waitingTime": "2天6小时",
    "priority": "urgent",
    "suggestedAction": "请尽快完成签字操作"
  },
  "text": "【紧急催办】\n会签申请：新药入院审批\n当前节点：医务科签字\n负责人：李主任\n部门：医务科\n等待时间：2天6小时\n\n请尽快完成签字操作。"
}
```

#### POST /api/reminders/send

推送催办通知

**请求体：**

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| reminderId | string | 是 | 催办记录 ID |
| channel | string | 是 | 推送渠道：`wechat`, `dingtalk`, `print` |

**响应示例：**
```json
{
  "success": true,
  "channel": "wechat",
  "message": "催办通知已发送到企业微信"
}
```

### 统计

#### GET /api/stats/summary

获取统计摘要

**响应示例：**
```json
{
  "total": 19,
  "byStatus": {
    "pending": 0,
    "in_progress": 13,
    "completed": 6,
    "cancelled": 0
  },
  "averageProcessingTime": 2880,
  "overdueRate": 0.32,
  "departmentStats": [
    {
      "department": "药剂科",
      "count": 5
    },
    {
      "department": "医务科",
      "count": 4
    }
  ],
  "topStuckRequests": [
    {
      "id": "req-001",
      "title": "新药入院审批",
      "waitingDays": 3
    }
  ],
  "recentActivity": [
    {
      "type": "node_completed",
      "requestId": "req-001",
      "nodeName": "科室主任审核",
      "timestamp": "2026-04-28T14:30:00.000Z"
    }
  ]
}
```

## Webhook 配置说明

### 企业微信 Webhook

1. 在企业微信群中添加"群机器人"
2. 复制 Webhook 地址
3. 在 `.env` 中设置：
   ```
   ENABLE_WEBHOOK=true
   WECHAT_WEBHOOK_URL=https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=xxxxx
   ```

**推送效果示例：**
```
【催办提醒】
会签申请：新药入院审批
当前节点：医务科签字
负责人：李主任
部门：医务科
等待时间：2天6小时
紧急程度：紧急

请尽快完成签字操作。
```

### 钉钉 Webhook

1. 在钉钉群中添加"自定义机器人"
2. 复制 Webhook 地址（安全设置选择"自定义关键词"，填入"催办"）
3. 在 `.env` 中设置：
   ```
   ENABLE_WEBHOOK=true
   DINGTALK_WEBHOOK_URL=https://oapi.dingtalk.com/robot/send?access_token=xxxxx
   ```

### 打印催办单

如果未配置 Webhook，系统会生成可打印的催办单内容：

```
╔══════════════════════════════════════════════════════════╗
║                    【催办通知单】                         ║
╠══════════════════════════════════════════════════════════╣
║  会签申请：新药入院审批                                   ║
║  当前节点：医务科签字                                    ║
║  负责人：李主任                                          ║
║  部门：医务科                                            ║
║  等待时间：2天6小时                                      ║
║  紧急程度：紧急                                          ║
║  建议操作：请尽快完成签字操作                            ║
╚══════════════════════════════════════════════════════════╝
```

## 配置说明

复制 `.env.example` 为 `.env` 并配置：

| 变量 | 说明 | 默认值 |
|------|------|--------|
| PORT | 服务端口 | 3000 |
| ENABLE_WEBHOOK | 是否启用 Webhook 推送 | false |
| WECHAT_WEBHOOK_URL | 企业微信 Webhook 地址 | - |
| DINGTALK_WEBHOOK_URL | 钉钉 Webhook 地址 | - |
| DATA_DIR | 数据目录 | ./data |
| LOG_DIR | 日志目录 | ./logs |
| OVERDUE_WARNING_MINUTES | 超时预警阈值（分钟） | 1440 (24h) |
| OVERDUE_CRITICAL_MINUTES | 超时严重阈值（分钟） | 4320 (72h) |
| VITE_API_BASE_URL | 前端 API 地址 | http://localhost:3000 |
| VITE_WS_URL | WebSocket 地址 | ws://localhost:3000 |

## Docker 部署

```bash
# 构建并启动
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止
docker-compose down
```

容器启动后：
- 前端：http://localhost:3000
- 后端 API：http://localhost:3000
- WebSocket：ws://localhost:3000

## 使用场景

1. **医务科/医保办日常督办**：打开看板，查看有哪些会签卡在哪个节点，点击催办
2. **科主任了解本科室会签进度**：筛选本科室的会签申请，查看节点停留时间
3. **超时预警**：系统自动标红超时节点，相关人员及时处理
4. **数据统计**：查看各部门会签数量、平均处理时间、超时率等指标

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
