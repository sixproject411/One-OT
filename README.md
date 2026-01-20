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

### Core Features

1. **Dashboard Overview**
   - Real-time factory status summary
   - Equipment health indicators
   - Critical alerts display
   - Key performance metrics

2. **Equipment Monitoring**
   - Live status indicators (running/stopped/maintenance)
   - Operational parameters display
   - Historical trend charts
   - Equipment cards with quick stats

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

5. **User Management**
   - Firebase Authentication
   - Role-based access control (user/admin)
   - User profile management
   - Activity logging

### Future Enhancements

- Remote control capabilities
- Predictive maintenance module
- Mobile application
- Multi-site support
- Advanced analytics with ML
- Integration with ERP systems

---

## Projects

OT-UPA-Insight currently hosts the following IoT monitoring projects:

### 1. UPA Energy Monitoring
**Category**: Monitoring | **Status**: Active

Real-time power consumption, peak load, and energy efficiency monitoring for factory equipment.

### 2. UPA Mixer Automation
**Category**: Automation | **Status**: Active

Automation control for mixing lines with live temperature checks and process optimization.

### 3. UPA Biscuit Counter
**Category**: Analytics | **Status**: Active

Production counting and throughput tracking for biscuit manufacturing lines.

### 4. UPA Tray Watcher
**Category**: Monitoring | **Status**: Active

Tray movement tracking and loss detection across production stations.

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
| **Firebase Firestore** | Real-time database |
| **Node.js** | Runtime environment (future) |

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

# Install dev dependency
pnpm add -D <package-name>

# Remove package
pnpm remove <package-name>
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
├── app/                          # Next.js App Router
│   ├── (dashboard)/              # Protected dashboard routes
│   │   ├── about/                # About page
│   │   ├── activity/             # Activity log page
│   │   ├── admin/                # Admin pages
│   │   │   └── projects/         # Project status management
│   │   ├── profile/              # User profile page
│   │   └── projects/             # Project hub & individual projects
│   │       ├── energy-monitoring/
│   │       ├── mixer-automation/
│   │       ├── biscuit-counter/
│   │       └── tray-watcher/
│   ├── auth/                     # Authentication routes
│   │   ├── login/
│   │   ├── register/
│   │   └── forgot-password/
│   ├── layout.tsx                # Root layout
│   ├── page.tsx                  # Home page (redirects to projects)
│   └── globals.css               # Global styles
├── components/
│   ├── admin/                    # Admin-specific components
│   ├── auth/                     # Authentication components
│   ├── dashboard/                # Dashboard layout components
│   ├── profile/                  # Profile management components
│   ├── projects/                 # Project-related components
│   ├── sidebar-layout.tsx        # Sidebar layout wrapper
│   ├── dashboard-layout.tsx      # Dashboard content wrapper
│   └── ui/                       # Shadcn UI components
├── lib/
│   ├── firebase/
│   │   ├── auth.ts               # Auth functions
│   │   ├── auth-context.tsx      # Auth provider
│   │   ├── config.ts             # Firebase initialization
│   │   ├── firestore.ts          # Firestore operations
│   │   └── projects.ts           # Project data operations
│   ├── data/
│   │   └── projects.ts           # Static project definitions
│   ├── hooks/
│   │   └── use-role.ts           # Role-based access hook
│   ├── types/
│   │   ├── project.ts            # Project types
│   │   └── user.ts               # User types
│   └── utils/
│       ├── validators.ts         # Zod validation schemas
│       └── random-account.ts     # Utility functions
├── public/                       # Static assets
├── AGENTS.md                     # Development guidelines
├── eslint.config.mjs             # ESLint configuration
├── next.config.ts                # Next.js configuration
├── package.json                  # Project dependencies
├── pnpm-lock.yaml                # pnpm lock file
└── tsconfig.json                 # TypeScript configuration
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
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐        │
│  │   About     │  │   Activity  │  │   Auth      │        │
│  └─────────────┘  └─────────────┘  └─────────────┘        │
└─────────────────────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                      Firebase Platform                       │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐        │
│  │  Auth       │  │ Firestore   │  │   (Future)  │        │
│  │  Service    │  │  Database   │  │   Cloud Fn  │        │
│  └─────────────┘  └─────────────┘  └─────────────┘        │
└─────────────────────────────────────────────────────────────┘
```

### Data Flow

1. **Frontend → Firebase Auth**: User authentication and session management
2. **Frontend → Firestore**: Real-time data sync for project status and user profiles
3. **Project Pages**: Individual dashboards for each IoT monitoring project
4. **Admin Panel**: Real-time project status management with live updates

### Routing Structure

```
/                           # Redirects to /projects
├── auth/
│   ├── login/              # User login
│   ├── register/           # User registration
│   └── forgot-password/    # Password recovery
├── projects/               # Project hub (main dashboard)
│   ├── energy-monitoring/  # Energy monitoring project
│   ├── mixer-automation/   # Mixer automation project
│   ├── biscuit-counter/    # Production counter project
│   └── tray-watcher/       # Tray tracking project
├── about/                  # About OT Group & project info
├── activity/               # Activity log (placeholder)
├── profile/                # User profile management
└── admin/
    └── projects/           # Admin project status management
```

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

Example: `feat(projects): add real-time status update`

---

## Security

### Security Measures

- Firebase Authentication with email/password
- Role-based access control (user/admin)
- Secure session persistence (local/session)
- Input validation with Zod schemas
- Environment variables for sensitive config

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
- Authentication & Database by [Firebase](https://firebase.google.com)
