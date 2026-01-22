# Firmware Flowcharts

## 1. WiFi Task Flow (WiFi.ino)
This task runs on Core 0 as a background process to manage connectivity and synchronization.

```text
+-------------------------+
|      START TASK         |
+-------------------------+
            |
            v
+-------------------------+
|    Init WiFi & mDNS     |
+-------------------------+
            |
            v
/-------------------------\
|      INFINITE LOOP      | <---------------------------------------+
\-------------------------/                                         |
            |                                                       |
            v                                                       |
+-------------------------+                                         |
|  WiFiManager Process    |                                         |
+-------------------------+                                         |
            |                                                       |
            v                                                       |
+---------------------------+       No                              |
|   Time to Check WiFi?     | ------------------+                   |
+---------------------------+                   |                   |
            | Yes                               |                   |
            v                                   |                   |
+---------------------------+                   |                   |
| Check Connectivity / RSSI |                   |                   |
| (Reconnect if offline)    |                   |                   |
+---------------------------+                   |                   |
            |                                   |                   |
            v                                   v                   |
+---------------------------+       No                              |
| Time to Check Internet?   | ------------------+                   |
+---------------------------+                   |                   |
            | Yes                               |                   |
            v                                   |                   |
+---------------------------+                   |                   |
|    Ping 8.8.8.8 (TCP)     |                   |                   |
+---------------------------+                   |                   |
            |                                   |                   |
            v                                   v                   |
+---------------------------+       No                              |
|  IS ONLINE? (WiFi+Net)    | ------------------+                   |
+---------------------------+                   |                   |
            | Yes                               |                   |
            v                                   |                   |
+---------------------------+                   |                   |
|   FIREBASE OPERATIONS     |                   |                   |
| 1. app.loop()             |                   |                   |
| 2. setDeviceInfo()        |                   |                   |
| 3. syncFirebase()         |                   |                   |
| 4. Process Results        |                   |                   |
+---------------------------+                   |                   |
            |                                   |                   |
            v                                   |                   |
+---------------------------+                   |                   |
|    Check Time Sync        |                   |                   |
| (NTP if not synced)       |                   |                   |
+---------------------------+                   |                   |
            |                                   |                   |
            v                                   |                   |
+---------------------------+                   |                   |
|  History Event Pending?   |       No          |                   |
|      & Time Valid?        | ------------------+                   |
+---------------------------+                   |                   |
            | Yes                               |                   |
            v                                   |                   |
+---------------------------+                   |                   |
|    sendHistoryEvent()     |                   |                   |
+---------------------------+                   |                   |
            |                                   |                   |
            v                                   v                   |
+-------------------------------------------------------------------+
|                     vTaskDelay (100 ms)                           |
+-------------------------------------------------------------------+
```

## 2. Firebase Synchronization Logic (Firebase.ino)

### A. syncFirebase() (Realtime Status Update)
Updates live status (level, sensor state, RSSI) to Realtime Database.

```text
+-------------------------+
|      syncFirebase       |
+-------------------------+
            |
            v
+-----------------------------+
| Checks: WiFi? Net? Ready?   | -- No --> [ EXIT ]
+-----------------------------+
            | Yes
            v
+-----------------------------+
| Change Detected? (Diff Lvl) | -- Yes --+
+-----------------------------+          |
            | No                         |
            v                            v
+-----------------------------+    +-----------------------+
| Interval Timeout? (>30s)    |    | Min Interval Passed?  |
+-----------------------------+    | (>1s)                 |
            |                      +-----------------------+
            | No                         | Yes
            |                            v
            |                  +-----------------------+
            +----------------> |   Set SYNC = TRUE     |
                               +-----------------------+
                                         |
            +----------------------------+
            |
            v
+-----------------------------+       No
|      SYNC == TRUE?          | ------------> [ EXIT ]
+-----------------------------+
            | Yes
            v
+-----------------------------+
|  Build JSON Payload         |
|  (Lvl, Btn, RSSI, Uptime)   |
+-----------------------------+
            |
            v
+-----------------------------+
|  Database.update(Payload)   |
+-----------------------------+
            |
            v
+-----------------------------+
|   Update lastFirebaseSync   |
+-----------------------------+
```

### B. setDeviceInfo() (State Machine)
Sends static device information (Name, Location, Version) once per session.

```text
+-------------------------+
|     setDeviceInfo       |
+-------------------------+
            |
            v
+-----------------------------+
| Current State?              |
+-----------------------------+
      |             |              |
      v             v              v
[ INFO_SENT ]  [ INFO_SENDING ]  [ INFO_PENDING ]
      |             |              |
   (Do Nothing)     |              v
      |             |      +-----------------------+
      |             |      | Retry Delay Passed?   | -- No -> [ EXIT ]
      |             |      +-----------------------+
      |             |              | Yes
      |             v              v
      |      +--------------+  +-----------------------+
      |      | Timeout?     |  | Build Device Info JSON|
      |      | (>60s)       |  | (Name, Loc, Ver)      |
      |      +--------------+  +-----------------------+
      |         | Yes              |
      |         v                  v
      |      [ Set State: ]    [ Set State: ]
      |      [ INFO_PENDING ]  [ INFO_SENDING ]
      |                            |
      |                            v
      |                    +-----------------------+
      |                    | Database.set(Payload) |
      |                    +-----------------------+
      |                            |
      +----------------------------+
```
