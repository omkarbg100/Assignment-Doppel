# Scalable Recurring Salary & Bill Reminder System

A containerized, event-driven Node.js + Express microservices backend for managing recurring monthly salary and bill reminders, engineered to scale horizontally for **1,000,000+ users** using **MongoDB**, **Apache Kafka**, **Redis**, and **AWS ECS Fargate**.

---

## 1. System Architecture & Service Responsibilities

| Service | Port | Responsibility |
| --- | --- | --- |
| **API Gateway** ([api-gateway](file:///d:/Projects/assignment/services/api-gateway)) | `3000` | Central ingress, JWT verification, Redis-backed rate limiting, Zod request validation, correlation IDs (`x-request-id`), and downstream routing. |
| **User Service** ([user-service](file:///d:/Projects/assignment/services/user-service)) | `3001` | User registration (`bcrypt`), JWT login, profile & notification preference management, and Redis profile caching. |
| **Reminder Service** ([reminder-service](file:///d:/Projects/assignment/services/reminder-service)) | `3002` | CRUD operations for monthly `SALARY` and `BILL` reminders, month-end date clamping, Redis item caching + due-schedule sorted set sync, and Kafka event publishing. |
| **Scheduler Service** ([scheduler-service](file:///d:/Projects/assignment/services/scheduler-service)) | `3003` | Distributed polling using Redis locks (`SET NX PX`), per-cycle deduplication (`scheduled:<id>:<YYYY-MM>`), atomic next-month advancement, and Kafka `notification-jobs` dispatch. |
| **Notification Service** ([notification-service](file:///d:/Projects/assignment/services/notification-service)) | `3004` | Kafka consumer (`notification-service-group`), two-layer Redis + MongoDB idempotency checks, user preference lookup, simulated multi-channel delivery, and retry forwarding. |
| **Worker Service** ([worker-service](file:///d:/Projects/assignment/services/worker-service)) | `3005` | Consumes `notification-retry` and `notification-sent`, schedules exponential-backoff retries in Redis sorted sets, routes exhausted jobs to `notification-dlq`, and exposes `/metrics` & `/dlq`. |

### Architecture Diagram

```mermaid
flowchart LR
    Client["Client / Mobile / API Consumer"] --> ALB["API Gateway (:3000)\nJWT Auth + Redis Rate Limit"]

    ALB -->|/api/auth, /api/users| UserSvc["User Service (:3001)"]
    ALB -->|/api/reminders| ReminderSvc["Reminder Service (:3002)"]
    ALB -->|/api/notifications| NotifSvc["Notification Service (:3004)"]

    UserSvc <--> Mongo[("MongoDB")]
    ReminderSvc <--> Mongo
    SchedulerSvc["Scheduler Service (:3003)"] <--> Mongo
    NotifSvc <--> Mongo
    WorkerSvc["Worker Service (:3005)"] <--> Mongo

    ALB <--> Redis[("Redis\nRate Limit, Cache,\nLocks, Retry ZSET")]
    UserSvc <--> Redis
    ReminderSvc <--> Redis
    SchedulerSvc <--> Redis
    NotifSvc <--> Redis
    WorkerSvc <--> Redis

    ReminderSvc -->|reminder-events / notification-jobs| Kafka(("Apache Kafka"))
    SchedulerSvc -->|notification-jobs| Kafka
    Kafka -->|notification-jobs| NotifSvc
    NotifSvc -->|notification-retry / notification-sent| Kafka
    Kafka -->|notification-retry / notification-sent| WorkerSvc
    WorkerSvc -->|re-dispatch: notification-jobs\nexhausted: notification-dlq| Kafka
```

---

## 2. Asynchronous Kafka Communication

Kafka decouples reminder mutations and scheduling from notification delivery spikes (such as the 1st or last day of the month):

| Topic | Producer | Consumer | Key | Purpose |
| --- | --- | --- | --- | --- |
| `reminder-events` | `reminder-service` | Audit / Analytics | `userId` | Emits `reminder.created`, `reminder.updated`, `reminder.deleted`. |
| `notification-jobs` | `scheduler-service`, `reminder-service`, `worker-service` | `notification-service` | `userId` | Primary delivery queue partitioned by `userId` for parallel scaling. |
| `notification-retry` | `notification-service` | `worker-service` | `userId` | Failed deliveries forwarded for delayed exponential backoff. |
| `notification-dlq` | `worker-service` | Ops / Alerting | `userId` | Jobs exceeding `MAX_RETRY_ATTEMPTS` (default `3`). |
| `notification-sent` | `notification-service` | `worker-service` | `userId` | Successful delivery audit events for metrics tracking. |

---

## 3. How Redis Is Used

1. **API Rate Limiting (`api-gateway`)**: Fixed-window counters `ratelimit:<user|ip>:<bucket>` protect downstream services during traffic spikes.
2. **Profile & Reminder Caching (`user-service`, `reminder-service`)**: Keys `user:profile:<userId>` and `reminder:item:<id>` offload MongoDB reads during bursty notification lookups.
3. **Due Schedule Index (`reminder-service`, `scheduler-service`)**: Sorted set `reminders:due_schedule` scores active reminders by `nextRunAt` epoch milliseconds.
4. **Distributed Scheduler Lock (`scheduler-service`)**: `lock:scheduler:poll` (`SET NX PX` + Lua token release) guarantees only one replica polls a cycle window at a time.
5. **Cycle & Delivery Idempotency (`scheduler-service`, `notification-service`)**: `scheduled:<reminderId>:<YYYY-MM>` and `idemp:notif:<idempotencyKey>` prevent duplicate notifications.
6. **Delayed Exponential Backoff Queue (`worker-service`)**: Sorted set `retry:delayed_queue` stores retries scored by `executeAtMs` and pops ready jobs atomically with a Lua script.

---

## 4. Database Schema & API Endpoints

### MongoDB Collections & Indexes
- **`users`**: `name`, `email` (unique index), `passwordHash`, `phone`, `timezone`, `notificationPreferences { email, push, sms }`.
- **`reminders`**: `userId`, `title`, `type` (`SALARY` | `BILL`), `amount`, `currency`, `category`, `recipient`, `dueDay` (`1..31`), `advanceNoticeDays`, `recurrence` (`MONTHLY`), `channels`, `nextDueDate`, `nextRunAt`, `lastNotifiedCycle`, `isActive`.
  - Indexes: `{ isActive: 1, nextRunAt: 1 }` (batch scheduling), `{ userId: 1, isActive: 1, nextDueDate: 1 }`, `{ userId: 1, type: 1, category: 1 }`.
- **`notificationlogs`**: `idempotencyKey` (unique index), `reminderId`, `userId`, `title`, `type`, `amount`, `currency`, `recipient`, `billingCycle`, `channels`, `status` (`PROCESSING` | `SENT` | `RETRYING` | `FAILED_DLQ`), `attempts`, `lastError`, `sentAt`.
  - Indexes: `{ userId: 1, createdAt: -1 }`, `{ status: 1, updatedAt: -1 }`.

### API Endpoints (via API Gateway `:3000`)
- `GET /health` — Gateway + Redis health check.
- `POST /api/auth/register` — Register a new user and return JWT.
- `POST /api/auth/login` — Authenticate and return JWT.
- `GET /api/users/me` — Fetch authenticated user profile (JWT required).
- `PUT /api/users/me` — Update profile and notification preferences (JWT required).
- `POST /api/reminders` — Create monthly `SALARY` or `BILL` reminder (JWT required).
- `GET /api/reminders` — List paginated reminders with `type`, `category`, `isActive` filters (JWT required).
- `GET /api/reminders/:id` — Fetch single reminder (JWT required).
- `PUT /api/reminders/:id` — Update reminder and recalculate `nextRunAt` (JWT required).
- `DELETE /api/reminders/:id` — Delete reminder and evict cache (JWT required).
- `POST /api/reminders/:id/trigger` — Manually enqueue an immediate notification job (JWT required).
- `GET /api/notifications` — List notification delivery logs for the authenticated user (JWT required).

Sample requests are available in [postman_collection.json](file:///d:/Projects/assignment/docs/postman_collection.json) and [sample-requests.http](file:///d:/Projects/assignment/docs/sample-requests.http).

---

## 5. Scheduling & Notification Workflow

```mermaid
sequenceDiagram
    participant S as Scheduler Service
    participant R as Redis
    participant M as MongoDB
    participant K as Kafka
    participant N as Notification Service
    participant W as Worker Service

    S->>R: Acquire lock:scheduler:poll (SET NX PX)
    S->>M: Query active reminders (nextRunAt <= now)
    S->>R: Claim cycle slot (scheduled:id:YYYY-MM)
    S->>M: Advance nextDueDate & nextRunAt to next month
    S->>K: Publish notification.dispatch (idempotencyKey)
    K->>N: Consume notification-jobs
    N->>R: Check idemp:notif:<key> != SENT
    N->>M: Upsert NotificationLog (PROCESSING)
    alt Delivery succeeds
        N->>M: Mark SENT
        N->>R: Set idemp:notif:<key> = SENT
        N->>K: Publish notification.sent
    else Transient failure
        N->>M: Mark RETRYING
        N->>K: Publish notification.retry
        K->>W: Consume notification-retry
        W->>R: ZADD retry:delayed_queue (exponential backoff)
        W->>K: Re-publish to notification-jobs when due (or notification-dlq after max retries)
    end
```

---

## 6. Local Setup & Execution (Docker Compose)

1. Copy the environment template:
   ```bash
   cp .env.example .env
   ```
2. Build and start all infrastructure + 6 microservices:
   ```bash
   docker compose up --build -d
   ```
3. Verify service health:
   ```bash
   curl http://localhost:3000/health
   ```
4. Test failure/retry/DLQ simulation by creating a reminder with `"recipient": "fail@vendor.test"` (or setting `SIMULATE_FAILURE_RATE=0.3` in `.env`), calling `POST /api/reminders/:id/trigger`, and inspecting `GET http://localhost:3005/metrics` and `GET http://localhost:3005/dlq`.

---

## 7. AWS ECS Fargate Deployment & Scaling Strategy

Prepared deployment manifests and sizing documentation live in:
- Task definitions: [ecs-task-definitions](file:///d:/Projects/assignment/infra/aws/ecs-task-definitions)
- Auto-scaling rules: [scaling-policy.json](file:///d:/Projects/assignment/infra/aws/scaling-policy.json)
- Detailed AWS blueprint: [aws-ecs-architecture.md](file:///d:/Projects/assignment/docs/aws-ecs-architecture.md)

**Production AWS Stack**:
- **Application Load Balancer (ALB)** routes HTTPS traffic to `api-gateway` ECS Fargate tasks.
- **Amazon ECR** stores independent container images built from each service's `Dockerfile`.
- **Amazon ECS on AWS Fargate** runs each microservice independently with **ECS Service Auto Scaling** (scaling `api-gateway` by ALB request count and `notification-service` by Kafka consumer group lag across 32 partitions).
- **Amazon MSK** provides Multi-AZ Kafka clusters; **ElastiCache for Redis** handles caching, rate limiting, locks, and delayed retries; **MongoDB Atlas** provides managed sharded storage.
- **Amazon CloudWatch** ingests structured JSON logs from all containers via `awslogs` and triggers alarms on `notification-dlq` growth or consumer lag.

---

## 8. Environment Variables

See [.env.example](file:///d:/Projects/assignment/.env.example) for the complete list of ports, MongoDB/Redis/Kafka connection strings, JWT configuration, scheduler intervals, and retry backoff settings.
