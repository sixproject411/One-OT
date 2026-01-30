# HARDWARE DASHBOARD COMPONENTS

## OVERVIEW
Real-time monitoring dashboard components for factory IoT equipment and machinery control.

## STRUCTURE
```
components/dashboard/
├── cooler-monitor/         # Temperature and cooling system monitoring
├── energy-monitoring/      # Power consumption and efficiency tracking
├── tray-watcher/          # Tray movement and loss detection system
├── mixer/                 # Equipment mixing control interface
└── shared/                # Common dashboard utilities and placeholders
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Real-time data streams | dashboard.tsx files | Firebase RTDB integration |
| Temperature monitoring | cooler-monitor/ | Thermometer, Fan, Status indicators |
| Power analytics | energy-monitoring/ | Line charts, consumption metrics |
| Tray tracking | tray-watcher/ | Movement logs, loss detection |

## CONVENTIONS
- **Real-time updates**: useEffect with Firebase RTDB listeners
- **Component structure**: Large dashboard files (1000+ lines) with internal state
- **Data patterns**: useMemo for expensive calculations, useState for live values
- **Export functionality**: JSON/CSV download with date range filtering
- **Status indicators**: Online/Offline/Maintenance with color-coded badges
- **Date filtering**: react-day-picker integration with subDays helper