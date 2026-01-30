# Firebase Integration Domain

**Generated:** 2026-01-30
**Commit:** N/A
**Branch:** N/A

## OVERVIEW
Modular Firebase integration with strict client/server separation and domain-specific real-time data handling.

## STRUCTURE
```
lib/firebase/
├── config.ts              # Firebase app initialization and exports
├── auth.ts                 # Authentication operations with error handling
├── auth-context.tsx        # React context for auth state management
├── firestore.ts            # User profiles and favorites management
├── rtdb.ts                 # Realtime Database instance
├── projects.ts             # Project CRUD operations
├── users.ts                # User management utilities
├── positions.ts            # Job role and hierarchy management
├── activity.ts             # Audit logging and activity tracking
├── tray-watcher.ts         # Real-time tray monitoring subscriptions
├── tray-watcher-history.ts # Historical tray data operations
├── cooler-monitor.ts       # Cooling system real-time data
├── cooler-monitor-history.ts # Cooling system historical data
├── energy-monitoring.ts    # Power consumption real-time monitoring
├── energy-monitoring-history.ts # Energy usage historical analysis
├── mixer.ts                # Industrial mixer data operations
├── seed-projects.ts        # Database seeding utilities
└── seed-positions.ts       # Initial position data seeding
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Firebase initialization | config.ts | Single app instance with hot reload protection |
| Auth operations | auth.ts | Complete login/register/reset with rollback |
| User profile management | firestore.ts | Profile CRUD with favorites toggling |
| Real-time subscriptions | tray-watcher.ts, cooler-monitor.ts, energy-monitoring.ts | RTDB listeners with TypeScript interfaces |
| Historical data | *-history.ts files | Firestore collections for analytics |
| Data seeding | seed-*.ts files | Initial database population utilities |
| Activity logging | activity.ts | Security audit trail implementation |

## CONVENTIONS
- **Client/Server Separation:** Auth uses client SDK, Admin SDK only in server contexts
- **Modular Exports:** Each file exports domain-specific functions and interfaces
- **Error Handling:** Consistent error objects with user-friendly messages
- **Real-time Patterns:** Subscription functions return cleanup functions
- **Type Safety:** Strict TypeScript interfaces for all Firebase data structures
- **Environment Variables:** All Firebase config via NEXT_PUBLIC_* constants
- **Database Design:** Firestore for metadata, RTDB for high-frequency IoT data