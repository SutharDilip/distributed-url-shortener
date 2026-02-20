# Distributed URL Shortener (FAANG Edition) 🚀

A production-grade, distributed URL shortener designed for high scalability and low latency. This project implements the core system design patterns used by major tech companies like Google and Meta for services like `goo.gl` or `fb.me`.

## 🏗️ System Architecture

- **Load Balancer (Nginx/CloudFront)**: Distributes traffic across multiple app instances.
- **Application Layer (Node.js/TypeScript)**: Stateless service for creating and resolving URLs.
- **Cache Layer (Redis)**: Absorbs 90%+ of resolution traffic with LRU eviction.
- **Storage Layer (PostgreSQL)**: Source of truth with B-tree indexes for fast lookups.
- **Analytics (Async)**: Clicks are tracked asynchronously via Redis buffers to prevent DB bottlenecks.

## ✨ Key Features

- **Base62 Encoding**: Optimizes short code length (62^7 = ~3.5 trillion combinations).
- **Cache-First Strategy**: Resolution path latency is typically < 10ms.
- **Atomic Click Tracking**: Uses Redis memory-increments and periodic DB flushes.
- **Rate Limiting**: Tiered limiting for global traffic and strict limits for creation.
- **Zod Validation**: Strict schema enforcement for all API endpoints.
- **Graceful Shutdown**: Properly closes DB/Redis connections on SIGTERM.

## 🚀 Getting Started

### Prerequisites
- Docker & Docker Compose
- Node.js 20+ (for local development)

### Quick Start
1. Clone the repository
2. Run `docker-compose up -d`
3. The API will be live at `http://localhost:3000`

### API Endpoints
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/urls` | Create a short URL |
| GET | `/:code` | Resolve and redirect |
| GET | `/api/urls/:code/analytics` | Get click stats |
| DELETE | `/api/urls/:code` | Delete a URL |

## 🧪 Tech Stack
- **Backend**: Node.js, Express, TypeScript, NestJS (planned)
- **Database**: PostgreSQL
- **Cache**: Redis
- **DevOps**: Docker, GitHub Actions
- **Logging**: Winston
- **Validation**: Zod

## 🧠 FAANG Interview Talking Points
- **Scalability**: Horizontal scaling via stateless app instances.
- **Availability**: Multi-AZ RDS/Redis deployment strategies.
- **Latency**: Optimization via LRU caching for "hot" URLs.
- **Consistency**: ACID transactions for URL creation vs Eventual Consistency for analytics.

---
Built by **Dilip Suthar**
