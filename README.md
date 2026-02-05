# OT-UPA-Insight

IoT Monitoring & Control Portal for PT Ultra Prima Abadi (OT Group) Pandaan Factory.

---

## Table of Contents

1. [Company Background](#company-background)
2. [Project Background](#project-background)
3. [Overview](#overview)
4. [Features](#features)
5. [Projects](#projects)
6. [Target Users](#target-users)
7. [Technology Stack](#technology-stack)
8. [Getting Started](#getting-started)
9. [Available Commands](#available-commands)
10. [Project Structure](#project-structure)
11. [Architecture](#architecture)
12. [Development Guidelines](#development-guidelines)
13. [Security](#security)
14. [License](#license)

---

## Company Background

### PT Ultra Prima Abadi (UPA)

PT Ultra Prima Abadi is a major Fast Moving Consumer Goods (FMCG) company in Indonesia, established in 1976. It is the first business unit of **OT Group** (Orang Tua Group) in the consumer goods category.

**Key Facts:**

- **Founded**: 1976
- **Parent Company**: OT Group
- **Industry**: Food & Beverage Manufacturing
- **Location**: Pandaan Factory, Pasuruan, East Java, Indonesia
- **Employees**: 1,351+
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
- Manage projects and users dynamically

---

## Overview

OT-UPA-Insight is an industrial IoT (Internet of Things) monitoring and control portal built for the manufacturing environment. It provides a unified interface for managing multiple machines and devices across the factory floor.

### Key Characteristics

- **Web-based**: Accessible from any modern web browser
- **Real-time**: Live data updates using Firebase Realtime Database & Firestore
- **Scalable**: Dynamic project management allows adding new monitoring points without code changes
- **User-friendly**: Intuitive interface suitable for plant workers and supervisors
- **Secure**: Role-based access control (Admin, User, etc.) with Firebase Auth

---

## Features

### Core Features

1. **Dynamic Dashboard**
   - Real-time factory status summary
   - Dynamic project cards with live status
   - Quick access to active monitoring modules

2. **Admin & Management**
   - **Project Management**: Create, edit, and manage IoT projects directly from the UI
   - **User Management**: Manage user access, roles, and permissions
   - **Position Management**: Define job roles and hierarchy
   - **Data Seeding**: Tools to reset or seed initial data for testing/deployment

3. **Monitoring Modules**
   - **Universal Project View**: Generic status and parameter monitoring for any configured project
   - **Tray Watcher**: Specialized module for tracking tray movements and loss detection
   - **Energy Monitoring**: (Planned) Power consumption and efficiency tracking
   - **Automation Control**: (Planned) Remote control for specific machinery

4. **Data Tools**
   - **Export**: Export user and project data to JSON/Excel
   - **Logs**: Activity logging for security and audit trails

5. **Security**
   - Firebase Authentication
   - Protected Admin Routes
   - Role-Based Access Control (RBAC)

---

## Projects

OT-UPA-Insight supports dynamic project creation. The following are key project types currently supported or in development:

### 1. Tray Watcher (Active)
**Category**: Monitoring | **Status**: Active

A specialized module to track tray movement across production stations, detecting losses and optimizing throughput.
- **Real-time Tracking**: Live count of trays at each station
- **History**: Historical logs of tray movement
- **Alerts**: Notifications for unexpected tray delays or losses

### 2. General IoT Monitoring (Dynamic)
**Category**: Monitoring | **Status**: Active

The platform allows creating generic "Projects" which can represent any machine or line.
- **Status Tracking**: Online/Offline/Maintenance status
- **Parameter Monitoring**: Configurable data points
- **Project Cards**: Summary view on the dashboard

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
   - Add new devices via Admin panel
   - System administration
   - Manage project status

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
| **React 19** | UI library |
| **TypeScript** | Type-safe JavaScript |
| **Tailwind CSS v4** | Utility-first styling |
| **Shadcn UI** | Accessible component library |
| **Lucide React** | Icon library |
| **Sonner** | Toast notifications |

### Backend & Database

| Technology | Purpose |
|------------|---------|
| **Firebase Auth** | Authentication service |
| **Firebase Firestore** | NoSQL database for structured data (Projects, Users) |
| **Firebase Realtime Database** | Low-latency sync for live IoT data (Tray Watcher) |

### Infrastructure

| Technology | Purpose |
|------------|---------|
| **pnpm** | Package manager |
| **ESLint** | Code linting |
| **TypeScript** | Type checking |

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

   Copy `.env.example` to `.env.local` and fill in the Firebase configuration values:

   ```bash
   cp .env.example .env.local
   ```
   
    Ensure you have the following variables:
    ```env
    NEXT_PUBLIC_FIREBASE_API_KEY=...
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
    NEXT_PUBLIC_FIREBASE_DATABASE_URL=...
    NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
    NEXT_PUBLIC_FIREBASE_APP_ID=...
    ```

    Optional AI provider keys (for dynamic model list sync):
    ```env
    OPENAI_API_KEY=...
    ANTHROPIC_API_KEY=...
    GOOGLE_GENERATIVE_AI_API_KEY=...
    # or GOOGLE_API_KEY for Gemini list
    OPENROUTER_API_KEY=...
    GROQ_API_KEY=...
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

# Type-check TypeScript
npx tsc --noEmit
```

### Package Management

```bash
# Install all dependencies
pnpm install

# Install specific package
pnpm add <package-name>
```

---

## Project Structure

```
OT-UPA-Insight/
├── app/                          # Next.js App Router
│   ├── (dashboard)/              # Protected dashboard routes
│   │   ├── about/                # About page
│   │   ├── activity/             # Activity log page
│   │   ├── admin/                # Admin Panel
│   │   │   ├── projects/         # Project management
│   │   │   └── users/            # User management
│   │   ├── profile/              # User profile page
│   │   └── projects/             # Project Hub
│   │       └── [id]/             # Dynamic Project Details
│   ├── auth/                     # Authentication routes
│   │   ├── login/
│   │   ├── register/
│   │   └── forgot-password/
│   ├── layout.tsx                # Root layout
│   ├── page.tsx                  # Home page (redirects to projects)
│   └── globals.css               # Global styles
├── components/
│   ├── admin/                    # Admin components (Dialogs, Tables)
│   ├── auth/                     # Auth forms and guards
│   ├── dashboard/                # Dashboard widgets
│   ├── layout/                   # Layout components (Header, Sidebar)
│   ├── profile/                  # Profile forms
│   ├── projects/                 # Project cards & grids
│   └── ui/                       # Shadcn UI primitives
├── lib/
│   ├── firebase/
│   │   ├── auth.ts               # Auth logic
│   │   ├── config.ts             # App initialization
│   │   ├── firestore.ts          # DB helpers
│   │   ├── rtdb.ts               # Realtime DB initialization
│   │   ├── tray-watcher.ts       # Specific feature logic
│   │   └── seed-*.ts             # Data seeding utilities
│   ├── hooks/                    # Custom React hooks
│   ├── types/                    # TS interfaces
│   └── utils/                    # Shared utilities
├── public/                       # Static assets
├── AGENTS.md                     # Agentic Development Guidelines
├── eslint.config.mjs             # ESLint config
├── next.config.ts                # Next.js config
├── package.json                  # Dependencies
└── tsconfig.json                 # TypeScript config
```

---

## Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    OT-UPA-Insight Portal                     │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐        │
│  │   Projects  │  │   Admin     │  │   Profile   │        │
│  └─────────────┘  └─────────────┘  └─────────────┘        │
│         │               │                │                  │
└─────────┼───────────────┼────────────────┼──────────────────┘
          │               │                │
          ▼               ▼                ▼
┌─────────────────────────────────────────────────────────────┐
│                      Firebase Platform                       │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐        │
│  │  Auth       │  │ Firestore   │  │ Realtime DB │        │
│  │  Service    │  │ (Metadata)  │  │ (Live Data) │        │
│  └─────────────┘  └─────────────┘  └─────────────┘        │
└─────────────────────────────────────────────────────────────┘
```

### Data Flow

1. **Frontend → Firebase Auth**: User authentication and session management.
2. **Frontend → Firestore**: Stores User Profiles, Project Metadata (Name, Status, Config), and Logs.
3. **Frontend → Realtime DB**: Stores high-frequency IoT data (e.g., Tray Watcher sensor data) for live updates.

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
```

---

## Security

### Security Measures

- **Authentication**: Firebase Auth (Email/Password).
- **Authorization**: Custom RBAC system (Super Admin, Admin, User).
- **Route Protection**: `protected-route.tsx` and `admin-route.tsx` guards.
- **Validation**: Zod schemas for all form inputs.
- **Environment**: Sensitive keys managed via `.env`.

### Sensitive Data

Never commit:
- `.env` files
- API keys or tokens
- Passwords or secrets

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
