# AWS ECS Fargate Deployment & 1M-User Scaling Architecture

## Infrastructure Mapping

| Local (Docker Compose) | AWS Managed Service | Purpose |
| --- | --- | --- |
| Docker Containers | Amazon ECS on AWS Fargate | Serverless container orchestration across multiple Availability Zones |
| Local Docker Builds | Amazon ECR | Private image registry per microservice (`reminder/<service>`) |
| `api-gateway` port 3000 | Application Load Balancer (ALB) | TLS termination, path routing, health checks to `api-gateway` tasks |
| Internal Docker DNS | AWS Cloud Map (`reminder.local`) | Private service discovery (`user-service.reminder.local`, etc.) |
| `apache/kafka` | Amazon MSK (Managed Streaming for Apache Kafka) | Multi-AZ durable event backbone (`notification-jobs`, `notification-retry`, `notification-dlq`) |
| `redis:7-alpine` | Amazon ElastiCache for Redis (Cluster Mode) | Rate limiting, profile/reminder caching, scheduler locks, idempotency, retry sorted sets |
| `mongo:7` | MongoDB Atlas (M30+ Sharded Cluster via VPC Peering) | Persistent user, reminder, and notification audit logs |
| `stdout` JSON logs | Amazon CloudWatch Logs & Container Insights | Centralized log aggregation, alarms on DLQ & consumer lag |

## Capacity Sizing for 1,000,000 Users

- **Data Volume**: Assuming 5 active monthly reminders per user = 5M reminder documents (~2.5 GB working index in MongoDB Atlas).
- **Peak Morning Burst**: Salary and bill alerts often cluster on the 1st, 5th, 15th, and 30th of the month.
  - 5M reminders/month with 20% concentrated on peak days = ~1M notifications/day (~300–1,000 msg/sec during peak dispatch windows).
- **Kafka Partitioning**: Partition `notification-jobs` into **32 partitions** keyed by `userId`. Up to **32 Fargate tasks** of `notification-service` can consume in parallel while preserving per-user ordering.
- **Scheduler Coordination**: Run 2+ `scheduler-service` tasks across AZs for high availability. The Redis distributed lock (`lock:scheduler:poll`) and per-cycle claim keys (`scheduled:<reminderId>:<YYYY-MM>`) prevent duplicate scheduling.
- **Database Protection**:
  - `api-gateway` enforces Redis rate limiting per user/IP.
  - `user-service` caches profiles in ElastiCache (`user:profile:<userId>`) so `notification-service` bursts avoid hitting MongoDB for user lookups.
  - `reminder-service` and `scheduler-service` rely on the compound index `{ isActive: 1, nextRunAt: 1 }` so batch scans stay O(log N + batch).
