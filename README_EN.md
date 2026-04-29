# SignFlow Tracker - Multi-Department Sign-Off Progress Monitoring Dashboard

## Project Overview

A real-time dashboard that visualizes multi-department sign-off applications, showing exactly where each request is stuck, who hasn't signed yet, and how long until timeout. Automatically generates reminder cards and supports push notifications, allowing the Medical Affairs Office or Medical Insurance Office to instantly see status and send reminders with one click.

## Features

- **Real-time Kanban**: Instantly view all sign-off request statuses, bottleneck locations, and wait times
- **Overdue Alerts**: Automatically detect overdue nodes with severity-based notifications (warning / critical)
- **One-Click Reminders**: Generate reminder cards with a single click, supporting WeChat Work, DingTalk, or print
- **Statistics Dashboard**: Status distribution, average processing time, overdue rate, department sign-off volume, and more
- **WebSocket Real-time Updates**: Status changes are pushed automatically without page refresh
- **CLI Data Generation**: Simulate realistic sign-off data for testing and demos

## Dashboard Preview

```
┌─────────────────────────────────────────────────────────────────┐
│  SignFlow Tracker                    [●] Connected  [Refresh]    │
├──────────┬──────────────────────────────────────────────────────┤
│          │  Total: 19  |  In Progress: 13  |  Completed: 6  |   │
│  Dashboard│  Overdue Rate:                                   │
│  Statistics│  ████████████████████████░░░░░░░░░  68%          │
│          │                                                       │
│  ───────  │  ┌─────────────────────────────────────────────┐    │
│  Overdue Nodes│  │ [In Progress] New Drug Admission Approval │    │
│    (3)   │  │ Applicant: Zhang San | Dept: Pharmacy       │    │
│          │  │ ████████░░░░░░░░░  3/8 nodes                │    │
│          │  │ Current: Medical Affairs Signature [2d 3h]    │    │
│          │  │ [Remind]                                       │    │
│          │  └─────────────────────────────────────────────┘    │
│          │                                                       │
│          │  ┌─────────────────────────────────────────────┐    │
│          │  │ [In Progress] Equipment Purchase Request     │    │
│          │  │ ████████████████░░░░░░  4/10 nodes         │    │
│          │  │ Current: Finance Approval ⚠️ 5h overdue       │    │
│          │  └─────────────────────────────────────────────┘    │
└──────────┴──────────────────────────────────────────────────────┘
```

## Tech Stack

- **Backend**: Node.js + TypeScript + Express + WebSocket
- **Frontend**: React + TypeScript + Vite + Zustand + TanStack Query
- **Data**: JSON file storage (with in-memory caching support)

## Quick Start

### Requirements

- Node.js >= 18.0.0
- npm >= 9.0.0

### Install Dependencies

```bash
npm install
```

### Generate Sample Data

```bash
npm run generate-data
```

### Start Backend Server

```bash
npm run dev:server
```

Backend runs at http://localhost:3000

### Start Frontend Dev Server

```bash
npm run dev:web
```

Frontend runs at http://localhost:5173 (automatically proxies /api to backend)

### Build Production

```bash
npm run build
```

Build outputs:
- Backend: `dist/server/`
- Frontend: `dist/web/`

### Run Tests

```bash
npm test
```

## Project Structure

```
signflow-tracker/
├── src/
│   ├── server/           # Backend service
│   │   ├── routes/      # API routes
│   │   │   ├── signrequests.ts  # Sign request routes
│   │   │   ├── nodes.ts         # Node routes
│   │   │   ├── stats.ts         # Statistics routes
│   │   │   └── reminders.ts      # Reminder routes
│   │   ├── engine.ts     # State calculation engine
│   │   ├── storage.ts   # Data storage
│   │   ├── reminder.ts  # Reminder text generation
│   │   ├── websocket.ts # WebSocket service
│   │   ├── events.ts    # Event type definitions
│   │   └── index.ts     # Server entry point
│   ├── cli/             # CLI tools
│   │   └── generator.ts # Sample data generation
│   ├── shared/          # Shared types
│   │   └── types.ts     # Data model definitions
│   └── web/             # Frontend app
│       └── src/
│           ├── components/  # React components
│           ├── pages/       # Pages
│           ├── hooks/       # Custom hooks
│           ├── api/        # API client
│           └── store/      # Zustand state management
├── data/
│   └── signrequests.json  # Sign request data
├── logs/                 # Log directory
├── buymeacoffee.png      # Donation image
├── .env.example          # Environment variable template
├── Dockerfile            # Docker build file
└── docker-compose.yml    # Docker Compose config
```

## API Documentation

### Health Check

| Method | Path | Description |
|--------|------|-------------|
| GET | /health | Service health check |

**Response Example:**
```json
{
  "status": "ok",
  "timestamp": "2026-04-30T10:00:00.000Z",
  "uptime": 3600
}
```

### Sign Requests

#### GET /api/signrequests

Get list of sign requests

**Query Parameters:**

| Param | Type | Description | Example |
|-------|------|-------------|---------|
| status | string | Filter by status | `pending`, `in_progress`, `completed`, `cancelled` |
| department | string | Filter by department | `Medical Affairs` |
| sortBy | string | Sort field | `createdAt`, `updatedAt`, `waitingTime`, `overdueLevel` |
| sortOrder | string | Sort direction | `asc`, `desc` |
| page | number | Page number | `1` |
| pageSize | number | Items per page | `10` |

**Response Example:**
```json
{
  "data": [
    {
      "id": "req-001",
      "title": "New Drug Admission Approval",
      "applicant": "Zhang San",
      "department": "Pharmacy",
      "status": "in_progress",
      "createdAt": "2026-04-28T08:00:00.000Z",
      "updatedAt": "2026-04-29T10:30:00.000Z",
      "waitingTime": 180,
      "overdueLevel": "warning",
      "nextPendingNode": {
        "id": "node-003",
        "name": "Medical Affairs Signature",
        "assignee": "Director Li"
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

Get sign request details

**Path Parameters:**

| Param | Description |
|-------|-------------|
| id | Sign request ID |

**Response Example:**
```json
{
  "id": "req-001",
  "title": "New Drug Admission Approval",
  "applicant": "Zhang San",
  "department": "Pharmacy",
  "status": "in_progress",
  "priority": "high",
  "createdAt": "2026-04-28T08:00:00.000Z",
  "updatedAt": "2026-04-29T10:30:00.000Z",
  "nodes": [
    {
      "id": "node-001",
      "name": "Department Director Review",
      "type": "department_director",
      "assignee": "Director Wang",
      "status": "completed",
      "enteredAt": "2026-04-28T08:00:00.000Z",
      "completedAt": "2026-04-28T14:30:00.000Z",
      "comment": "Approved"
    },
    {
      "id": "node-002",
      "name": "Medical Affairs Signature",
      "type": "medical_affairs",
      "assignee": "Director Li",
      "status": "active",
      "enteredAt": "2026-04-28T14:30:00.000Z",
      "expectedDuration": 1440,
      "waitingTime": 180
    }
  ],
  "waitingTime": 180,
  "overdueLevel": "warning",
  "nextPendingNode": {...},
  "stuckReason": "Node stalled at Medical Affairs signature for over 24 hours",
  "nextAction": "Contact Director Li to expedite signature",
  "progress": {
    "total": 8,
    "completed": 3,
    "percentage": 37.5
  }
}
```

#### PATCH /api/signrequests/:id/nodes/:nodeId

Update node status

**Path Parameters:**

| Param | Description |
|-------|-------------|
| id | Sign request ID |
| nodeId | Node ID |

**Request Body:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| status | string | Yes | New status: `waiting`, `active`, `completed`, `skipped`, `overdue` |
| comment | string | No | Comment/note |

**State Transition Rules:**
- `waiting` → `active`, `skipped`
- `active` → `completed`, `skipped`, `overdue`
- `overdue` → `active`, `completed`, `skipped`
- `completed` / `skipped` → (terminal state, cannot transition)

### Nodes

#### GET /api/nodes/overdue

Get all overdue nodes

**Response Example:**
```json
{
  "data": [
    {
      "id": "node-002",
      "name": "Medical Affairs Signature",
      "type": "medical_affairs",
      "assignee": "Director Li",
      "department": "Medical Affairs",
      "status": "overdue",
      "enteredAt": "2026-04-28T14:30:00.000Z",
      "expectedDuration": 1440,
      "actualDuration": 2880,
      "overdueLevel": "critical",
      "request": {
        "id": "req-001",
        "title": "New Drug Admission Approval",
        "applicant": "Zhang San",
        "department": "Pharmacy"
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

### Reminders

#### POST /api/reminders

Generate reminder notification

**Request Body:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| requestId | string | Yes | Sign request ID |
| nodeId | string | Yes | Node ID |
| type | string | Yes | Reminder type: `normal`, `urgent`, `critical` |

**Response Example:**
```json
{
  "id": "reminder-001",
  "requestId": "req-001",
  "nodeId": "node-002",
  "reminderType": "urgent",
  "createdAt": "2026-04-30T10:00:00.000Z",
  "card": {
    "title": "[Urgent] New Drug Admission Approval",
    "requestTitle": "New Drug Admission Approval",
    "currentNode": "Medical Affairs Signature",
    "assignee": "Director Li",
    "department": "Medical Affairs",
    "waitingTime": "2d 6h",
    "priority": "urgent",
    "suggestedAction": "Please complete the signature promptly"
  },
  "text": "[Urgent Reminder]\nSign Request: New Drug Admission Approval\nCurrent Node: Medical Affairs Signature\nPerson in Charge: Director Li\nDepartment: Medical Affairs\nWait Time: 2d 6h\n\nPlease complete the signature promptly."
}
```

#### POST /api/reminders/send

Send reminder notification

**Request Body:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| reminderId | string | Yes | Reminder record ID |
| channel | string | Yes | Delivery channel: `wechat`, `dingtalk`, `print` |

**Response Example:**
```json
{
  "success": true,
  "channel": "wechat",
  "message": "Reminder sent to WeChat Work"
}
```

### Statistics

#### GET /api/stats/summary

Get statistics summary

**Response Example:**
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
      "department": "Pharmacy",
      "count": 5
    },
    {
      "department": "Medical Affairs",
      "count": 4
    }
  ],
  "topStuckRequests": [
    {
      "id": "req-001",
      "title": "New Drug Admission Approval",
      "waitingDays": 3
    }
  ],
  "recentActivity": [
    {
      "type": "node_completed",
      "requestId": "req-001",
      "nodeName": "Department Director Review",
      "timestamp": "2026-04-28T14:30:00.000Z"
    }
  ]
}
```

## Webhook Configuration

### WeChat Work Webhook

1. Add a "Group Robot" in your WeChat Work group
2. Copy the Webhook URL
3. Configure in `.env`:
   ```
   ENABLE_WEBHOOK=true
   WECHAT_WEBHOOK_URL=https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=xxxxx
   ```

**Push Example:**
```
【Reminder】
Sign Request: New Drug Admission Approval
Current Node: Medical Affairs Signature
Person in Charge: Director Li
Department: Medical Affairs
Wait Time: 2d 6h
Urgency: Urgent

Please complete the signature promptly.
```

### DingTalk Webhook

1. Add a "Custom Bot" in your DingTalk group
2. Copy the Webhook URL (select "Custom Keywords" in security settings, enter "催办")
3. Configure in `.env`:
   ```
   ENABLE_WEBHOOK=true
   DINGTALK_WEBHOOK_URL=https://oapi.dingtalk.com/robot/send?access_token=xxxxx
   ```

### Print Reminder Form

If webhook is not configured, the system generates printable reminder content:

```
╔══════════════════════════════════════════════════════════╗
║                    【Reminder Form】                      ║
╠══════════════════════════════════════════════════════════╣
║  Sign Request: New Drug Admission Approval               ║
║  Current Node: Medical Affairs Signature                ║
║  Person in Charge: Director Li                          ║
║  Department: Medical Affairs                             ║
║  Wait Time: 2d 6h                                       ║
║  Urgency: Urgent                                        ║
║  Suggested Action: Please complete signature promptly    ║
╚══════════════════════════════════════════════════════════╝
```

## Configuration

Copy `.env.example` to `.env` and configure:

| Variable | Description | Default |
|----------|-------------|---------|
| PORT | Server port | 3000 |
| ENABLE_WEBHOOK | Enable webhook push | false |
| WECHAT_WEBHOOK_URL | WeChat Work Webhook URL | - |
| DINGTALK_WEBHOOK_URL | DingTalk Webhook URL | - |
| DATA_DIR | Data directory | ./data |
| LOG_DIR | Log directory | ./logs |
| OVERDUE_WARNING_MINUTES | Overdue warning threshold (minutes) | 1440 (24h) |
| OVERDUE_CRITICAL_MINUTES | Overdue critical threshold (minutes) | 4320 (72h) |
| VITE_API_BASE_URL | Frontend API URL | http://localhost:3000 |
| VITE_WS_URL | WebSocket URL | ws://localhost:3000 |

## Docker Deployment

```bash
# Build and start
docker-compose up -d

# View logs
docker-compose logs -f

# Stop
docker-compose down
```

After container starts:
- Frontend: http://localhost:3000
- Backend API: http://localhost:3000
- WebSocket: ws://localhost:3000

## Use Cases

1. **Medical Affairs/Medical Insurance Office daily supervision**: Open the dashboard to see which sign-offs are stuck at which nodes, click to send reminders
2. **Department heads view department sign-off progress**: Filter sign requests by department, view node wait times
3. **Overdue alerts**: System automatically highlights overdue nodes for timely handling
4. **Data statistics**: View sign-off volume, average processing time, overdue rate by department

---

## Support the Author

If you find this project helpful, feel free to support the author!
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Currency | Address |
|----------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
