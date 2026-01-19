# OT-UPA-Insight

IoT Monitoring & Control Portal for PT Ultra Prima Abadi (OT Group) Pandaan Factory.

---

## Table of Contents

1. [Company Background](#company-background)
2. [Project Background](#project-background)
3. [Overview](#overview)
4. [Features](#features)
5. [Target Users](#target-users)
6. [Technology Stack](#technology-stack)
7. [Getting Started](#getting-started)
8. [Available Commands](#available-commands)
9. [Project Structure](#project-structure)
10. [Architecture](#architecture)
11. [Development Guidelines](#development-guidelines)
12. [Security](#security)
13. [License](#license)

---

## Company Background

### PT Ultra Prima Abadi (UPA)

PT Ultra Prima Abadi is a major Fast Moving Consumer Goods (FMCG) company in Indonesia, established in 1976. It is the first business unit of **OT Group** (Orang Tua Group) in the consumer goods category.

**Key Facts:**
- **Founded**: 1976
- **Parent Company**: OT Group
- **Industry**: Food & Beverage Manufacturing
- **Location**: Pandaan Factory, Pasuruan, East Java, Indonesia
- **Website**: https://www.ot.id

### OT Group

OT Group is a renowned Indonesian FMCG conglomerate known for producing many leading brands in Indonesia, including:

- **Beverages**: Teh Gelas, Teh Kotak, Fruit Tea, MintZ
- **Snacks**: Tango, Oops, Fullo, Klop, Chizmill, Jagak, Walut
- **Personal Care**: Kiranti, Formula

---

## Project Background

### The Need

As part of PT Ultra Prima Abadi's ongoing commitment to operational excellence and digital transformation, the Engineering department (Project/R&D division) identified the need for a centralized monitoring and control system for factory equipment and machinery.

Factory environments contain numerous machines, devices, and equipment that require:
- Real-time operational monitoring
- Performance tracking and analytics
- Remote control capabilities
- Automated alerts and notifications
- Historical data for maintenance and optimization

### The Solution

**OT-UPA-Insight** is a web-based IoT portal that serves as the central hub for all factory monitoring and control operations. This platform enables authorized personnel to:

- View real-time status of all connected equipment
- Monitor operational parameters (temperature, pressure, speed, etc.)
- Track production metrics and KPIs
- Receive instant alerts for anomalies
- Control equipment remotely (where permitted)

---

## Overview

OT-UPA-Insight is an industrial IoT (Internet of Things) monitoring and control portal built for the manufacturing environment. It provides a unified interface for managing multiple machines and devices across the factory floor.

### Key Characteristics

- **Web-based**: Accessible from any modern web browser
- **Real-time**: Live data updates for immediate visibility
- **Scalable**: Designed to support multiple equipment types and future expansion
- **User-friendly**: Intuitive interface suitable for plant workers and supervisors
- **Secure**: Role-based access control for different user levels

---

## Features

### Phase 1 (Core Features)

1. **Dashboard Overview**
   - Real-time factory status summary
   - Equipment health indicators
   - Critical alerts display
   - Key performance metrics

2. **Equipment Monitoring**
   - Live status indicators (running/stopped/maintenance)
   - Operational parameters display
   - Historical trend charts
   - Equipment卡片 with quick stats

3. **Alert System**
   - Real-time notifications for anomalies
   - Configurable threshold alerts
   - Alert history and logs
   - Escalation workflow support

4. **Reports & Analytics**
   - Production reports
   - Equipment utilization metrics
   - Energy consumption analysis
   - Export capabilities (PDF, Excel)

### Future Phases (Planned)

- Remote control capabilities
- Predictive maintenance module
- Mobile application
- Multi-site support
- Advanced analytics with ML
- Integration with ERP systems

---

## Target Users

### Primary Users

1. **Plant Workers**
   - View equipment status
   - Acknowledge alerts
   - View production counts

2. **Supervisors**
   - Monitor team area performance
   - Generate reports
   - Manage alerts

3. **Engineers (R&D/Project)**
   - Configure equipment settings
   - Add new devices
   - System administration

4. **Management**
   - Executive dashboards
   - KPIs and metrics
   - Performance analytics

---

## Technology Stack

### Frontend

| Technology | Purpose |
|------------|---------|
| **Next.js 16** | React framework with App Router |
| **TypeScript** | Type-safe JavaScript |
| **Tailwind CSS** | Utility-first styling |
| **Shadcn UI** | Accessible component library |
| **Lucide React** | Icon library |
| **Recharts** | Data visualization/charts |

### Backend (Future)

| Technology | Purpose |
|------------|---------|
| **Node.js** | Runtime environment |
| **MQTT** | IoT messaging protocol |
| **PostgreSQL** | Time-series data storage |
| **Redis** | Caching and real-time |

### Infrastructure

| Technology | Purpose |
|------------|---------|
| **pnpm** | Package manager |
| **ESLint** | Code linting |
| **Prettier** | Code formatting |
| **Git** | Version control |

---

## Getting Started

### Prerequisites

- Node.js 18+ installed
- pnpm package manager (preferred)

### Installation

1. **Clone the repository**

   ```bash
   git clone <repository-url>
   cd OT-UPA-Insight
   ```

2. **Install dependencies**

   ```bash
   pnpm install
   ```

3. **Configure environment variables**

   Copy `.env.example` to `.env.local` and fill in the values:

   ```bash
   cp .env.example .env.local
   ```

4. **Start the development server**

   ```bash
   pnpm dev
   ```

5. **Access the application**

   Open [http://localhost:3113](http://localhost:3113) in your browser.

---

## Available Commands

### Development

```bash
# Start development server (port 3113)
pnpm dev

# Run with custom port
pnpm dev -p <port>
```

### Production

```bash
# Build for production
pnpm build

# Start production server (port 3114)
pnpm start

# Start with custom port
pnpm start -p <port>
```

### Code Quality

```bash
# Run ESLint
pnpm lint

# Fix linting errors
pnpm lint --fix
```

### Package Management

```bash
# Install all dependencies
pnpm install

# Install specific package
pnpm add <package-name>

# Install dev dependency
pnpm add -D <package-name>

# Remove package
pnpm remove <package-name>

# Update all dependencies
pnpm update

# Check outdated packages
pnpm outdated
```

### UI Components

```bash
# Add Shadcn UI component
pnpm dlx shadcn@latest add <component-name>

# Example: Add button and card
pnpm dlx shadcn@latest add button card dialog form input table
```

---

## Project Structure

```
OT-UPA-Insight/
├── .github/                  # GitHub configuration
│   └── copilot-instructions.md
├── .kilocode/                # AI assistant rules
│   └── rules/
│       ├── code-style.md
│       ├── context7-workflow.md
│       ├── nextjs-conventions.md
│       ├── package-management.md
│       ├── security.md
│       ├── tech-stack.md
│       └── ui-components.md
├── .next/                    # Next.js build output
├── app/                      # Next.js App Router
│   ├── layout.tsx            # Root layout
│   ├── page.tsx              # Home page
│   ├── globals.css           # Global styles
│   ├── favicon.ico           # Favicon
│   └── [routes]/             # Additional routes
│       ├── dashboard/
│       ├── monitoring/
│       ├── alerts/
│       └── reports/
├── components/
│   ├── ui/                   # Shadcn UI components
│   │   ├── button.tsx
│   │   ├── card.tsx
│   │   ├── dialog.tsx
│   │   └── ...
│   ├── dashboard/            # Dashboard components
│   ├── monitoring/           # Monitoring components
│   ├── alerts/               # Alert components
│   └── reports/              # Report components
├── lib/                      # Utility functions
│   ├── utils.ts              # Common utilities (cn, etc.)
│   ├── api.ts                # API client
│   ├── mqtt.ts               # MQTT client
│   └── hooks/                # Custom React hooks
├── public/                   # Static assets
│   ├── images/
│   └── icons/
├── types/                    # TypeScript type definitions
├── AGENTS.md                 # Development guidelines
├── eslint.config.mjs         # ESLint configuration
├── next.config.ts            # Next.js configuration
├── package.json              # Project dependencies
├── pnpm-lock.yaml            # pnpm lock file
├── tailwind.config.ts        # Tailwind configuration
└── tsconfig.json             # TypeScript configuration
```

---

## Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    OT-UPA-Insight Portal                     │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐        │
│  │   Dashboard │  │  Monitoring │  │    Alerts   │        │
│  └─────────────┘  └─────────────┘  └─────────────┘        │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐        │
│  │   Reports   │  │   Settings  │  │   Admin     │        │
│  └─────────────┘  └─────────────┘  └─────────────┘        │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      API Gateway                             │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐        │
│  │  REST API   │  │  MQTT       │  │  WebSocket  │        │
│  │  Endpoints  │  │  Broker     │  │  Server     │        │
│  └─────────────┘  └─────────────┘  └─────────────┘        │
└─────────────────────────────────────────────────────────────┘
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
      ┌───────────┐   ┌───────────┐   ┌───────────┐
      │ Equipment │   │   Sensors │   │  Gateway  │
      │    A      │   │    B      │   │   Server  │
      └───────────┘   └───────────┘   └───────────┘
```

### Data Flow

1. **Equipment → Gateway**: Machines send data via MQTT/Modbus/OPC-UA
2. **Gateway → Server**: Data aggregated and processed
3. **Server → Frontend**: Real-time updates via WebSocket
4. **Frontend → Users**: Interactive dashboard displays

---

## Development Guidelines

### Code Style

This project follows strict coding standards. See [AGENTS.md](./AGENTS.md) for detailed guidelines including:

- TypeScript conventions
- Naming conventions
- Import organization
- React component patterns
- Error handling
- Security best practices

### Branch Strategy

```
main          # Production-ready code
develop       # Development branch
feature/*     # Feature branches
bugfix/*      # Bug fix branches
hotfix/*      # Emergency fixes
```

### Commit Messages

Follow conventional commit format:

```
<type>(<scope>): <description>

Types:
- feat: New feature
- fix: Bug fix
- docs: Documentation
- style: Formatting
- refactor: Restructuring
- test: Testing
- chore: Maintenance
```

Example: `feat(monitoring): add real-time temperature display`

---

## Security

### Security Measures

- Role-based access control (RBAC)
- Encrypted communication (HTTPS/WSS)
- Input validation and sanitization
- Secure session management
- Audit logging

### Sensitive Data

Never commit:
- `.env` files with credentials
- API keys or tokens
- Passwords or secrets
- Configuration files with sensitive data

---

## License

Internal use only - PT Ultra Prima Abadi (OT Group)

---

## Contact

### Project Team

- **Department**: Engineering (Project/R&D)
- **Company**: PT Ultra Prima Abadi
- **Location**: Pandaan Factory, Pasuruan, East Java, Indonesia
- **Parent**: OT Group (Orang Tua Group)

### Support

For technical support or questions, contact the development team through internal channels.

---

## Acknowledgments

- Built with [Next.js](https://nextjs.org)
- UI Components by [Shadcn UI](https://ui.shadcn.com)
- Styled with [Tailwind CSS](https://tailwindcss.com)
- Icons by [Lucide](https://lucide.dev)
