export interface KBArticle {
  id: string
  slug: string
  title: string
  description: string
  content: string
  readTime: number
  tags: string[]
  category: 'Getting Started' | 'Device Management' | 'Monitoring' | 'Troubleshooting'
  requiredRole: 'user' | 'admin'
}

export const kbData: KBArticle[] = [
  // Getting Started (3 articles)
  {
    id: "kb-001",
    slug: "getting-started",
    title: "Getting Started with OT-UPA Insight",
    description: "Quick introduction and initial setup guide to start using the platform",
    content: `
      <h2>Welcome to OT-UPA Insight</h2>
      <p>OT-UPA Insight is an IoT monitoring and control portal specifically designed for PT. Ultra Prima Abadi's Pandaan Factory. This platform allows you to monitor equipment in real-time, receive automated alerts, and manage all your IoT devices from a centralized dashboard.</p>
      
      <h3>Key Features</h3>
      <ul>
        <li><strong>Real-time Monitoring:</strong> View live data from all your devices on an intuitive dashboard</li>
        <li><strong>Automated Alerts:</strong> Get notified when conditions exceed configured thresholds</li>
        <li><strong>Historical Data:</strong> Access and analyze past readings and events</li>
        <li><strong>Device Management:</strong> Add, configure, and monitor multiple IoT devices</li>
        <li><strong>Activity Logging:</strong> Track all system activities for audit purposes</li>
        <li><strong>Data Export:</strong> Export data to Excel or JSON for further analysis</li>
      </ul>

      <h3>First Steps</h3>
      <ol>
        <li>Log in with your account credentials</li>
        <li>Navigate to the Projects dashboard</li>
        <li>Explore your assigned projects</li>
        <li>View devices within each project</li>
        <li>Check the Activity log to understand system events</li>
      </ol>

      <h3>Getting Help</h3>
<<<<<<< HEAD
      <p>If you have questions, visit the Help Center (you're already here!), check the Knowledge Base for detailed guides, or contact support at sixproject411@gmail.com.</p>
=======
      <p>If you have questions, visit the Help Center (you're already here!), check the Knowledge Base for detailed guides, or contact support at iwan.dwp@gmail.com.</p>
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
    `,
    readTime: 5,
    tags: ["getting-started", "general", "introduction"],
    category: "Getting Started",
    requiredRole: "user",
  },
  {
    id: "kb-002",
    slug: "creating-your-first-project",
    title: "Creating Your First Project",
    description: "Step-by-step guide to create and set up a new project in OT-UPA Insight",
    content: `
      <h2>Creating a New Project</h2>
      <p>Projects are the main organizational unit in OT-UPA Insight. Each project contains multiple devices and associated data. Follow these steps to create your first project.</p>

      <h3>Step 1: Access Project Management</h3>
      <p>Click on <strong>Admin → Manage Projects</strong> in the sidebar (admin users only). You'll see a list of existing projects with options to create a new one.</p>

      <h3>Step 2: Click "Create Project"</h3>
      <p>Click the <strong>Create Project</strong> button at the top of the projects list. A form will appear with the following fields:</p>
      <ul>
        <li><strong>Project Name:</strong> A descriptive name for your project (e.g., "Tray Monitoring System")</li>
        <li><strong>Description:</strong> Optional details about the project's purpose</li>
        <li><strong>Category:</strong> Select a category (e.g., Production, Quality, Safety)</li>
        <li><strong>Status:</strong> Choose Active, Maintenance, or Inactive</li>
      </ul>

      <h3>Step 3: Configure Access Control</h3>
      <p>Decide who can access this project. You can restrict access to specific users or leave it open to all users in your organization. Assign appropriate roles to users (Worker, Supervisor, Engineer).</p>

      <h3>Step 4: Save the Project</h3>
      <p>Click <strong>Create</strong> to save your project. You'll be redirected to the project dashboard where you can begin adding devices.</p>

      <h3>Next Steps</h3>
      <p>After creating your project, you can:</p>
      <ul>
        <li>Add devices to monitor</li>
        <li>Configure alerts and thresholds</li>
        <li>Invite other users to the project</li>
        <li>Set up monitoring rules</li>
      </ul>
    `,
    readTime: 4,
    tags: ["projects", "getting-started", "setup"],
    category: "Getting Started",
    requiredRole: "admin",
  },
  {
    id: "kb-003",
    slug: "understanding-user-roles",
    title: "Understanding User Roles and Permissions",
    description: "Comprehensive overview of different user roles and what they can do",
    content: `
      <h2>User Roles in OT-UPA Insight</h2>
      <p>OT-UPA Insight has three main user roles, each with specific permissions designed for different job functions.</p>

      <h3>Plant Worker</h3>
      <p><strong>Primary Responsibility:</strong> Monitor equipment status and respond to alerts</p>
      <ul>
        <li>View dashboards and real-time data</li>
        <li>View alerts and notifications</li>
        <li>Acknowledge alerts</li>
        <li>View activity logs (personal only)</li>
        <li><strong>Cannot:</strong> Configure devices, change settings, or manage users</li>
      </ul>

      <h3>Supervisor</h3>
      <p><strong>Primary Responsibility:</strong> Monitor performance, generate reports, manage alerts</p>
      <ul>
        <li>All Plant Worker permissions, plus:</li>
        <li>Configure alert thresholds</li>
        <li>Manage projects and devices</li>
        <li>Export data to Excel/JSON</li>
        <li>View all activity logs</li>
        <li>Generate reports and analytics</li>
        <li><strong>Cannot:</strong> Manage system users or change system settings</li>
      </ul>

      <h3>Engineer</h3>
      <p><strong>Primary Responsibility:</strong> System configuration, device setup, administration</p>
      <ul>
        <li>All Supervisor permissions, plus:</li>
        <li>Add and configure new devices</li>
        <li>Manage system users and roles</li>
        <li>Configure system-wide settings</li>
        <li>Access advanced device configuration</li>
        <li>View and edit device logs</li>
        <li>Full system administration access</li>
      </ul>

      <h3>Requesting Role Changes</h3>
      <p>If you need a different role, contact your system administrator with your request. Provide your employee ID and the new role you require, along with justification.</p>
    `,
    readTime: 3,
    tags: ["users", "permissions", "roles"],
    category: "Getting Started",
    requiredRole: "user",
  },

  // Device Management (3 articles)
  {
    id: "kb-004",
    slug: "adding-devices",
    title: "Adding and Configuring Devices",
    description: "Complete guide to add IoT devices to your project",
    content: `
      <h2>Adding Devices to Your Project</h2>
      <p>Devices are the IoT sensors and controllers that send data to OT-UPA Insight. This guide walks you through adding a device to your project.</p>

      <h3>Prerequisites</h3>
      <ul>
        <li>A device that is compatible with OT-UPA Insight</li>
        <li>Device is powered on and ready for configuration</li>
        <li>Your factory WiFi network name (SSID) and password</li>
        <li>Access to the project (Engineer or Supervisor role)</li>
      </ul>

      <h3>Step 1: Access Device Management</h3>
      <p>Navigate to your project and click <strong>Add Device</strong> button. A dialog will appear with device configuration fields.</p>

      <h3>Step 2: Enter Device Information</h3>
      <p>Fill in the following information:</p>
      <ul>
        <li><strong>Device Name:</strong> A descriptive name (e.g., "Tray Counter Unit 1")</li>
        <li><strong>Device Type:</strong> Select from dropdown (Tray Watcher, Energy Monitor, etc.)</li>
        <li><strong>Location:</strong> Physical location in the factory</li>
        <li><strong>Description:</strong> Optional details about the device</li>
      </ul>

      <h3>Step 3: Configure WiFi Settings</h3>
      <p>Using the device's physical interface or companion app:</p>
      <ol>
        <li>Access the device's WiFi configuration menu</li>
        <li>Enter your factory WiFi SSID</li>
        <li>Enter the WiFi password</li>
        <li>Select "Save" on the device</li>
      </ol>

      <h3>Step 4: Connect the Device</h3>
      <p>Back in OT-UPA Insight, click <strong>Connect Device</strong>. The system will search for the device on your network. This may take 30-60 seconds.</p>

      <h3>Step 5: Verify Connection</h3>
      <p>Once connected, you should see:</p>
      <ul>
        <li>Device status changes to "Connected"</li>
        <li>Device ID appears in the interface</li>
        <li>Firmware version is displayed</li>
        <li>Last seen timestamp updates</li>
      </ul>

      <h3>Step 6: Configure Device Settings</h3>
      <p>Click the device to open its settings page and configure:</p>
      <ul>
        <li>Alert thresholds</li>
        <li>Sampling intervals</li>
        <li>Unit preferences</li>
        <li>Calibration values (if applicable)</li>
      </ul>

      <h3>Troubleshooting</h3>
      <p>If the device doesn't connect:</p>
      <ul>
        <li>Verify WiFi SSID and password are correct</li>
        <li>Check device is in configuration mode</li>
        <li>Restart the device and try again</li>
        <li>Ensure device firmware is up to date</li>
      </ul>
    `,
    readTime: 6,
    tags: ["devices", "configuration", "setup"],
    category: "Device Management",
    requiredRole: "admin",
  },
  {
    id: "kb-005",
    slug: "device-connectivity",
    title: "Device Connectivity and Network Requirements",
    description: "Learn about network setup and troubleshooting connectivity",
    content: `
      <h2>Device Connectivity Requirements</h2>
      <p>OT-UPA Insight devices require stable network connectivity to function properly. This guide covers network requirements and troubleshooting.</p>

      <h3>Network Requirements</h3>
      <ul>
        <li><strong>WiFi 2.4 GHz or 5 GHz:</strong> Devices support both frequencies</li>
        <li><strong>Internet Speed:</strong> Minimum 1 Mbps recommended</li>
        <li><strong>Stability:</strong> Devices need consistent connection; intermittent WiFi causes data gaps</li>
        <li><strong>Range:</strong> Devices should be within WiFi router range (typically 30-50 meters)</li>
        <li><strong>Security:</strong> WPA2 or WPA3 encryption recommended; open networks supported but not recommended</li>
      </ul>

      <h3>Checking Device Connectivity</h3>
      <p>In the device details page, you can see:</p>
      <ul>
        <li><strong>Status:</strong> Connected, Offline, or Connecting</li>
        <li><strong>Last Seen:</strong> When the device last sent data</li>
        <li><strong>Signal Strength:</strong> WiFi signal quality (if available)</li>
        <li><strong>Uptime:</strong> How long the device has been running</li>
      </ul>

      <h3>Common Connectivity Issues</h3>
      
      <h4>Device Shows "Offline"</h4>
      <ul>
        <li>Check if the device is powered on</li>
        <li>Verify WiFi network is accessible</li>
        <li>Check if the device is still in range of WiFi router</li>
        <li>Look for any error lights on the device</li>
        <li>Restart the device (power off for 10 seconds, then on)</li>
      </ul>

      <h4>Weak Signal</h4>
      <ul>
        <li>Move device closer to WiFi router</li>
        <li>Remove obstacles between device and router</li>
        <li>Check if other devices are interfering (microwaves, cordless phones)</li>
        <li>Restart the WiFi router</li>
        <li>Consider adding a WiFi repeater or mesh network</li>
      </ul>

      <h4>Frequent Disconnections</h4>
      <ul>
        <li>Update device firmware to latest version</li>
        <li>Change WiFi channel in router settings (try channels 1, 6, or 11 for 2.4 GHz)</li>
        <li>Check for WiFi interference using a WiFi analyzer app</li>
        <li>Reduce the number of connected devices on the network</li>
      </ul>

      <h3>Best Practices</h3>
      <ul>
        <li>Place WiFi routers in central locations for optimal coverage</li>
        <li>Keep device firmware updated</li>
        <li>Monitor device connection status regularly</li>
        <li>Log offline events in activity logs for analysis</li>
        <li>Test connectivity in different factory locations before permanent installation</li>
      </ul>
    `,
    readTime: 5,
    tags: ["devices", "networking", "troubleshooting"],
    category: "Device Management",
    requiredRole: "admin",
  },
  {
    id: "kb-006",
    slug: "supported-devices",
    title: "Supported Devices and Hardware",
    description: "Complete list of compatible devices and specifications",
    content: `
      <h2>Supported Devices</h2>
      <p>OT-UPA Insight supports the following IoT devices. Each device has specific capabilities and requirements.</p>

      <h3>Tray Watcher</h3>
      <p><strong>Purpose:</strong> Track production trays and detect tray loss/damage</p>
      <ul>
        <li><strong>Sensors:</strong> RFID or optical sensors</li>
        <li><strong>Data Points:</strong> Tray ID, count, status, temperature</li>
        <li><strong>Update Frequency:</strong> Real-time (every event)</li>
        <li><strong>Power:</strong> USB or battery powered</li>
        <li><strong>Dimensions:</strong> 150mm × 100mm × 50mm</li>
        <li><strong>WiFi:</strong> 2.4/5 GHz dual-band</li>
      </ul>

      <h3>Energy Monitoring Device</h3>
      <p><strong>Purpose:</strong> Monitor power consumption and electrical parameters</p>
      <ul>
        <li><strong>Sensors:</strong> CT clamps for current measurement</li>
        <li><strong>Data Points:</strong> Voltage, current, power, energy, frequency</li>
        <li><strong>Update Frequency:</strong> Every 10-60 seconds (configurable)</li>
        <li><strong>Power:</strong> Mains power 220V AC</li>
        <li><strong>Accuracy:</strong> ±2% for voltage and current</li>
        <li><strong>WiFi:</strong> 2.4 GHz</li>
      </ul>

      <h3>Cooler Monitor</h3>
      <p><strong>Purpose:</strong> Monitor temperature and humidity in cooling units</p>
      <ul>
        <li><strong>Sensors:</strong> Digital temperature and humidity sensors</li>
        <li><strong>Data Points:</strong> Temperature, humidity, compressor status</li>
        <li><strong>Update Frequency:</strong> Every 5 minutes</li>
        <li><strong>Power:</strong> USB or battery powered</li>
        <li><strong>Accuracy:</strong> ±0.5°C, ±3% RH</li>
        <li><strong>Range:</strong> -20°C to +60°C</li>
      </ul>

      <h3>Biscuit Counter</h3>
      <p><strong>Purpose:</strong> Count production output in real-time</p>
      <ul>
        <li><strong>Sensors:</strong> Optical counter</li>
        <li><strong>Data Points:</strong> Count, production speed, total today</li>
        <li><strong>Update Frequency:</strong> Real-time</li>
        <li><strong>Power:</strong> 24V DC</li>
        <li><strong>Accuracy:</strong> ±1 item per 10,000</li>
        <li><strong>Max Speed:</strong> 1000 items per minute</li>
      </ul>

      <h3>General Device Requirements</h3>
      <p>All devices must meet these minimum requirements:</p>
      <ul>
        <li>WiFi connectivity (2.4 or 5 GHz)</li>
        <li>Compatible firmware version (see device documentation)</li>
        <li>Power supply (mains or battery as specified)</li>
        <li>IP65 or better rating for factory environments</li>
        <li>MTBF (Mean Time Between Failures) ≥ 50,000 hours</li>
      </ul>

      <h3>Checking Device Compatibility</h3>
      <p>Before purchasing or installing a device:</p>
      <ol>
        <li>Contact your administrator with device specifications</li>
        <li>Check if device is listed above</li>
        <li>Verify firmware version matches requirements</li>
        <li>Ensure you have proper installation location and power availability</li>
      </ol>
    `,
    readTime: 4,
    tags: ["devices", "hardware", "specifications"],
    category: "Device Management",
    requiredRole: "admin",
  },

  // Monitoring (3 articles)
  {
    id: "kb-007",
    slug: "monitoring-and-alerts",
    title: "Setting Up Monitoring and Alerts",
    description: "Guide to configure monitoring rules and alert notifications",
    content: `
      <h2>Monitoring and Alerts</h2>
      <p>OT-UPA Insight can automatically monitor device data and alert you when conditions exceed configured thresholds. This guide explains how to set up monitoring and alerts.</p>

      <h3>Understanding Alerts</h3>
      <p>An alert is a notification triggered when a device reading exceeds a configured threshold. Alert types include:</p>
      <ul>
        <li><strong>Power Pulse:</strong> Triggered when power consumption changes significantly</li>
        <li><strong>Temperature Alert:</strong> When temperature exceeds or drops below threshold</li>
        <li><strong>Connectivity Alert:</strong> When device goes offline unexpectedly</li>
        <li><strong>Count Alert:</strong> When production count deviates from expected range</li>
        <li><strong>Custom Alert:</strong> User-defined conditions</li>
      </ul>

      <h3>Setting Alert Thresholds</h3>
      <ol>
        <li>Navigate to your project dashboard</li>
        <li>Click on the specific device</li>
        <li>Go to <strong>Settings → Alert Configuration</strong></li>
        <li>Select the alert type you want to configure</li>
        <li>Set the threshold value (upper limit, lower limit, or both)</li>
        <li>Choose alert severity (Critical, Warning, Info)</li>
        <li>Click <strong>Save</strong></li>
      </ol>

      <h3>Alert Severity Levels</h3>
      <ul>
        <li><strong>Critical:</strong> Immediate action required (red color, urgent sound)</li>
        <li><strong>Warning:</strong> Attention needed (orange color, audible alert)</li>
        <li><strong>Info:</strong> Informational only (blue color, silent)</li>
      </ul>

      <h3>Managing Alerts</h3>
      <p>Once an alert is triggered:</p>
      <ul>
        <li>Alert appears on the dashboard with the device status</li>
        <li>Notification banner appears at top of page</li>
        <li>Entry is created in the Activity log</li>
        <li>Users with appropriate role can acknowledge the alert</li>
        <li>Acknowledged alerts are marked as resolved</li>
      </ul>

      <h3>Viewing Alert History</h3>
      <p>To view past alerts:</p>
      <ol>
        <li>Click <strong>Activity</strong> in the sidebar</li>
        <li>Filter by Action: "Alert Triggered"</li>
        <li>Filter by Device (if needed)</li>
        <li>Click on any alert to see details</li>
      </ol>

      <h3>Best Practices</h3>
      <ul>
        <li>Set thresholds based on equipment specifications</li>
        <li>Avoid setting thresholds too tight (excessive false alerts)</li>
        <li>Avoid setting thresholds too loose (miss important conditions)</li>
        <li>Test alerts in controlled environment before production use</li>
        <li>Review and adjust thresholds periodically based on actual data</li>
        <li>Document the reason for each threshold setting</li>
      </ul>
    `,
    readTime: 6,
    tags: ["monitoring", "alerts", "configuration"],
    category: "Monitoring",
    requiredRole: "admin",
  },
  {
    id: "kb-008",
    slug: "understanding-dashboards",
    title: "Understanding the Dashboard",
    description: "Learn how to read and interpret the main dashboard",
    content: `
      <h2>Dashboard Overview</h2>
      <p>The main dashboard in OT-UPA Insight provides a centralized view of all your projects and devices. This guide explains each component.</p>

      <h3>Dashboard Layout</h3>
      <p>The dashboard is organized into several sections:</p>

      <h4>Header Section</h4>
      <ul>
        <li>Welcome message with your name</li>
        <li>Current time and date</li>
        <li>Quick action buttons</li>
      </ul>

      <h4>Projects Grid</h4>
      <ul>
        <li>Displays all projects you have access to</li>
        <li>Each project card shows:</li>
        <ul>
          <li>Project name and description</li>
          <li>Status indicator (Active/Maintenance/Inactive)</li>
          <li>Number of devices in the project</li>
          <li>Number of active alerts</li>
        </ul>
        <li>Click any card to view project details</li>
      </ul>

      <h4>Project Detail View</h4>
      <p>When you click on a project, you see:</p>
      <ul>
        <li><strong>Summary Section:</strong> Project statistics and status</li>
        <li><strong>Devices List:</strong> All devices in the project with current readings</li>
        <li><strong>Recent Alerts:</strong> Latest 5 alerts triggered</li>
        <li><strong>Activity Feed:</strong> Recent project activities</li>
      </ul>

      <h3>Device Cards</h3>
      <p>Each device is displayed as a card showing:</p>
      <ul>
        <li><strong>Device Icon:</strong> Visual indicator of device type</li>
        <li><strong>Device Name:</strong> User-configured name</li>
        <li><strong>Status Light:</strong> Green (online), Red (offline), Yellow (warning)</li>
        <li><strong>Current Reading:</strong> Latest sensor value with timestamp</li>
        <li><strong>Alert Indicator:</strong> Shows if there are active alerts</li>
      </ul>

      <h3>Status Indicators</h3>
      <ul>
        <li><strong>Green (✓):</strong> Device online, all normal</li>
        <li><strong>Yellow (!):</strong> Device online, warning alert active</li>
        <li><strong>Red (✗):</strong> Device offline or critical alert active</li>
        <li><strong>Gray (?):</strong> Device status unknown or never connected</li>
      </ul>

      <h3>Interacting with the Dashboard</h3>
      <ul>
        <li><strong>Click a device card:</strong> View detailed device information</li>
        <li><strong>Click "View Project":</strong> Open full project dashboard</li>
        <li><strong>Click alert badge:</strong> Jump to alert in Activity log</li>
        <li><strong>Hover over readings:</strong> See details and units</li>
      </ul>

      <h3>Dashboard Refresh</h3>
      <p>The dashboard updates automatically every 30 seconds. You can:</p>
      <ul>
        <li>Click the refresh icon for immediate update</li>
        <li>Change refresh interval in settings</li>
        <li>Pause auto-refresh during troubleshooting</li>
      </ul>

      <h3>Customizing Your View</h3>
      <p>Customize what you see on the dashboard:</p>
      <ul>
        <li>Arrange projects by dragging cards</li>
        <li>Show/hide inactive projects</li>
        <li>Change project display order (name, status, recent activity)</li>
        <li>Adjust card display density (compact, normal, detailed)</li>
      </ul>
    `,
    readTime: 4,
    tags: ["activity", "logs", "history"],
    category: "Monitoring",
    requiredRole: "user",
  },
  {
    id: "kb-009",
    slug: "activity-logs",
    title: "Understanding Activity Logs",
    description: "Learn how to review and interpret activity logs",
    content: `
      <h2>Activity Logs</h2>
      <p>The Activity Log records every action and event in OT-UPA Insight. This provides a complete audit trail of system usage and device behavior.</p>

      <h3>Accessing Activity Logs</h3>
      <p>Click <strong>Activity</strong> in the sidebar to view the activity log. You'll see a table with recent activities, paginated 10 entries per page.</p>

      <h3>Activity Log Columns</h3>
      <ul>
        <li><strong>Time:</strong> When the activity occurred (timestamp)</li>
        <li><strong>Project:</strong> Which project the activity relates to</li>
        <li><strong>Action:</strong> Type of activity (e.g., Power Pulse, Device Connected)</li>
        <li><strong>Target:</strong> What was affected (device or event name)</li>
        <li><strong>User:</strong> Who performed the action (admin users only)</li>
        <li><strong>Details:</strong> Additional metadata about the activity</li>
      </ul>

      <h3>Activity Types</h3>
      
      <h4>Device Activities</h4>
      <ul>
        <li><strong>Device Connected:</strong> Device came online</li>
        <li><strong>Device Disconnected:</strong> Device went offline</li>
        <li><strong>Power Pulse:</strong> Power consumption event</li>
        <li><strong>Reading Updated:</strong> New sensor data received</li>
      </ul>

      <h4>Alert Activities</h4>
      <ul>
        <li><strong>Alert Triggered:</strong> Threshold condition met</li>
        <li><strong>Alert Acknowledged:</strong> User acknowledged alert</li>
        <li><strong>Alert Resolved:</strong> Alert condition cleared</li>
      </ul>

      <h4>Configuration Activities</h4>
      <ul>
        <li><strong>Settings Updated:</strong> Device configuration changed</li>
        <li><strong>History Edited:</strong> Log entry was edited (admin only)</li>
        <li><strong>History Deleted:</strong> Log entry was deleted (admin only)</li>
      </ul>

      <h3>Searching and Filtering</h3>
      <p>Use the search box and filters to find specific activities:</p>
      <ul>
        <li><strong>Search by:</strong> Device name, project, user, or activity type</li>
        <li><strong>Filter by Date:</strong> View activities from specific date range</li>
        <li><strong>Filter by Action:</strong> Show only specific activity types</li>
        <li><strong>Filter by Project:</strong> View activities from one project</li>
        <li><strong>Filter by User:</strong> See all activities by specific user (admin)</li>
      </ul>

      <h3>Viewing Activity Details</h3>
      <p>Click on any activity row to expand and see full details including:</p>
      <ul>
        <li>Complete timestamp (down to seconds)</li>
        <li>Full description of what happened</li>
        <li>Associated device or event</li>
        <li>Metadata in JSON format (expandable)</li>
        <li>Related activities in the same timeframe</li>
      </ul>

      <h3>Exporting Activity Logs</h3>
      <p>Click the <strong>Export</strong> button to download activity logs in Excel or JSON format. You can:</p>
      <ul>
        <li>Export all logs or filtered results</li>
        <li>Choose date range</li>
        <li>Include or exclude columns</li>
        <li>Select output format (XLSX or JSON)</li>
      </ul>

      <h3>Best Practices</h3>
      <ul>
        <li>Review activity logs regularly to spot trends</li>
        <li>Export logs monthly for archival purposes</li>
        <li>Note timestamps when issues occur for correlation</li>
        <li>Track user activities for accountability</li>
        <li>Use logs for troubleshooting device issues</li>
      </ul>
    `,
    readTime: 3,
    tags: ["logs", "monitoring", "audit"],
    category: "Monitoring",
    requiredRole: "user",
  },

  // Troubleshooting (3 articles)
  {
    id: "kb-010",
    slug: "troubleshooting-device-connection",
    title: "Troubleshooting Device Connection Issues",
    description: "Common device connection problems and solutions",
    content: `
      <h2>Device Connection Troubleshooting</h2>
      <p>If your device is not connecting or frequently disconnecting, follow this troubleshooting guide.</p>

      <h3>Device Status Indicators</h3>
      <p>First, check what status your device is showing:</p>
      <ul>
        <li><strong>Connecting:</strong> Device is attempting to establish connection (wait 60 seconds)</li>
        <li><strong>Connected:</strong> Device is online and functioning normally</li>
        <li><strong>Offline:</strong> Device has lost connection and needs attention</li>
        <li><strong>Error:</strong> Device encountered an error; check error message</li>
      </ul>

      <h3>Quick Fixes</h3>
      <p>Try these steps first:</p>
      <ol>
        <li><strong>Restart the Device:</strong> Power off for 10 seconds, then power on again</li>
        <li><strong>Check WiFi:</strong> Verify your factory WiFi network is working</li>
        <li><strong>Check Power:</strong> Ensure device has adequate power supply</li>
        <li><strong>Check Distance:</strong> Device should be within WiFi router range</li>
        <li><strong>Refresh Dashboard:</strong> Click refresh to see latest status</li>
      </ol>

      <h3>Detailed Troubleshooting</h3>

      <h4>Issue: Device Never Connects</h4>
      <p><strong>Possible Causes & Solutions:</strong></p>
      <ul>
        <li>
          <strong>Wrong WiFi Password:</strong>
          <ul>
            <li>Go to device settings and re-enter WiFi password</li>
            <li>Verify no caps lock is accidentally enabled</li>
            <li>Check if password has been recently changed</li>
          </ul>
        </li>
        <li>
          <strong>Device Not in Configuration Mode:</strong>
          <ul>
            <li>Check device's physical buttons or controls</li>
            <li>Look for LED indicator showing configuration mode</li>
            <li>Consult device manual for configuration procedure</li>
          </ul>
        </li>
        <li>
          <strong>Device Firmware Outdated:</strong>
          <ul>
            <li>Check device firmware version</li>
            <li>Download latest firmware from manufacturer</li>
            <li>Follow firmware update procedure in device manual</li>
          </ul>
        </li>
        <li>
          <strong>Network Issues:</strong>
          <ul>
            <li>Test WiFi connection with another device</li>
            <li>Check router is functioning properly</li>
            <li>Verify internet connection is working</li>
            <li>Check if factory has firewall blocking device</li>
          </ul>
        </li>
      </ul>

      <h4>Issue: Device Connects Then Disconnects</h4>
      <p><strong>Possible Causes & Solutions:</strong></p>
      <ul>
        <li>
          <strong>Weak WiFi Signal:</strong>
          <ul>
            <li>Move device closer to WiFi router</li>
            <li>Remove obstacles between device and router</li>
            <li>Add WiFi repeater or mesh network</li>
          </ul>
        </li>
        <li>
          <strong>WiFi Interference:</strong>
          <ul>
            <li>Check for interfering devices (microwaves, cordless phones)</li>
            <li>Change WiFi channel in router settings</li>
            <li>Use 5 GHz band if available (less interference)</li>
          </ul>
        </li>
        <li>
          <strong>Power Supply Issues:</strong>
          <ul>
            <li>Check device power connector is secure</li>
            <li>Try different power outlet if using mains power</li>
            <li>Check battery level if device is battery powered</li>
          </ul>
        </li>
        <li>
          <strong>Software Issue:</strong>
          <ul>
            <li>Restart the device</li>
            <li>Update device firmware</li>
            <li>Reset device to factory settings and reconfigure</li>
          </ul>
        </li>
      </ul>

      <h4>Issue: Device Shows "Last Seen" Many Hours Ago</h4>
      <p>This indicates intermittent connectivity. Apply solutions from the "Disconnects" section above.</p>

      <h3>Getting Device Logs</h3>
      <p>If troubleshooting doesn't help:</p>
      <ol>
        <li>Note the exact time when the problem occurs</li>
        <li>Check device logs (if accessible via device interface)</li>
        <li>Check router logs for the device's MAC address</li>
        <li>Contact support with this information</li>
      </ol>

      <h3>When to Contact Support</h3>
<<<<<<< HEAD
      <p>If you've tried all steps above without success, contact support at sixproject411@gmail.com with:</p>
=======
      <p>If you've tried all steps above without success, contact support at iwan.dwp@gmail.com with:</p>
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
      <ul>
        <li>Device name and type</li>
        <li>Device ID</li>
        <li>When the problem started</li>
        <li>Steps you've already tried</li>
        <li>Any error messages seen</li>
        <li>Recent changes (WiFi, device location, power, etc.)</li>
      </ul>
    `,
    readTime: 5,
    tags: ["monitoring", "notifications", "setup"],
    category: "Monitoring",
    requiredRole: "admin",
  },

  {
    id: "kb-011",
    slug: "data-export",
    title: "Exporting Your Data",
    description: "Guide to export project data in various formats",
    content: `
      <h2>Data Export</h2>
      <p>OT-UPA Insight allows you to export your data for further analysis, reporting, or archival purposes. This guide explains how to export your data.</p>

      <h3>What Can Be Exported</h3>
      <ul>
        <li><strong>Activity Logs:</strong> Complete history of all system activities</li>
        <li><strong>Device Readings:</strong> Historical sensor data from devices</li>
        <li><strong>Project Data:</strong> Summary of projects and devices</li>
        <li><strong>Alert History:</strong> All alerts triggered with timestamps</li>
      </ul>

      <h3>Supported Export Formats</h3>
      <ul>
        <li><strong>XLSX (Excel):</strong> For use in spreadsheet applications, includes formatting</li>
        <li><strong>JSON:</strong> For data processing and integration with other systems</li>
      </ul>

      <h3>Exporting Activity Logs</h3>
      <ol>
        <li>Go to <strong>Activity</strong> in the sidebar</li>
        <li>Apply any filters to narrow down the data (optional)</li>
        <li>Click the <strong>Export</strong> button at the top</li>
        <li>Choose format: XLSX or JSON</li>
        <li>Click <strong>Download</strong></li>
      </ol>

      <h3>Exporting Project Data</h3>
      <ol>
        <li>Open your project from the Projects dashboard</li>
        <li>Click the <strong>Export</strong> button or menu icon</li>
        <li>Select what to export (devices, readings, alerts)</li>
        <li>Choose date range if applicable</li>
        <li>Select format: XLSX or JSON</li>
        <li>Click <strong>Download</strong></li>
      </ol>

      <h3>Understanding Exported Data</h3>

      <h4>Excel Format (XLSX)</h4>
      <p>Exported Excel files contain multiple sheets:</p>
      <ul>
        <li><strong>Summary:</strong> Overview of data and export date</li>
        <li><strong>Data:</strong> Actual records with columns and values</li>
        <li><strong>Metadata:</strong> Information about the export</li>
      </ul>
      <p>You can:</p>
      <ul>
        <li>Create charts and graphs</li>
        <li>Apply formulas and calculations</li>
        <li>Sort and filter data</li>
        <li>Create pivot tables for analysis</li>
      </ul>

      <h4>JSON Format</h4>
      <p>Exported JSON files contain structured data suitable for:</p>
      <ul>
        <li>Integration with other applications</li>
        <li>Programmatic processing</li>
        <li>Database import</li>
        <li>Custom reporting tools</li>
      </ul>
      <p>Example JSON structure:</p>
      <pre><code>{
  "export": {
    "timestamp": "2024-01-15T10:30:00Z",
    "project": "Tray Monitoring",
    "records": [
      {
        "time": "2024-01-15T10:15:00Z",
        "device": "Tray Counter 1",
        "value": 150
      }
    ]
  }
}</code></pre>

      <h3>Data Privacy and Security</h3>
      <ul>
        <li>Exported files contain sensitive data - handle carefully</li>
        <li>Don't share exported files via unsecured channels</li>
        <li>Delete temporary export files when no longer needed</li>
        <li>Only export data you have permission to access</li>
      </ul>

      <h3>Export Size Limits</h3>
      <p>Keep these limits in mind when exporting:</p>
      <ul>
        <li>Maximum 100,000 records per export</li>
        <li>If you need more, export in multiple date ranges</li>
        <li>Large exports may take a few minutes to generate</li>
      </ul>

      <h3>Common Use Cases</h3>
      <ul>
        <li><strong>Monthly Reports:</strong> Export activity logs for management review</li>
        <li><strong>Data Analysis:</strong> Export device readings to analyze trends</li>
        <li><strong>Compliance:</strong> Export logs for audit and compliance purposes</li>
        <li><strong>Troubleshooting:</strong> Export data related to specific issue for analysis</li>
        <li><strong>System Migration:</strong> Export all data before system upgrade</li>
      </ul>
    `,
    readTime: 4,
    tags: ["export", "data", "integration"],
    category: "Troubleshooting",
    requiredRole: "admin",
  },
  {
    id: "kb-012",
    slug: "best-practices",
    title: "Best Practices for Device Management",
    description: "Tips and recommendations for optimal system usage",
    content: `
      <h2>Best Practices for OT-UPA Insight</h2>
      <p>Follow these recommendations to get the most out of OT-UPA Insight and ensure reliable operation of your monitoring system.</p>

      <h3>Device Placement and Installation</h3>
      <ul>
        <li><strong>Optimal WiFi Coverage:</strong> Place devices within 30-50 meters of WiFi router</li>
        <li><strong>Away from Interference:</strong> Keep away from microwaves, cordless phones, and metal structures</li>
        <li><strong>Adequate Ventilation:</strong> Ensure devices have proper airflow to prevent overheating</li>
        <li><strong>Protection from Moisture:</strong> Keep devices away from direct water contact; use protective enclosures if needed</li>
        <li><strong>Secure Mounting:</strong> Mount devices securely to prevent accidental damage</li>
      </ul>

      <h3>Network Configuration</h3>
      <ul>
        <li><strong>Dedicated WiFi:</strong> Consider a dedicated network for IoT devices</li>
        <li><strong>Regular WiFi Checks:</strong> Monitor WiFi signal strength and quality</li>
        <li><strong>Router Placement:</strong> Place router in central location for optimal coverage</li>
        <li><strong>Channel Optimization:</strong> Use channels 1, 6, or 11 for 2.4 GHz to minimize interference</li>
        <li><strong>Backup Internet:</strong> Have backup internet connection for critical monitoring</li>
      </ul>

      <h3>Alert Configuration</h3>
      <ul>
        <li><strong>Realistic Thresholds:</strong> Set thresholds based on equipment specifications, not guesses</li>
        <li><strong>Test Before Deployment:</strong> Test alert thresholds in controlled environment first</li>
        <li><strong>Regular Review:</strong> Review and adjust thresholds quarterly based on actual data</li>
        <li><strong>Avoid Alert Fatigue:</strong> Don't set too many alerts; focus on critical conditions</li>
        <li><strong>Document Reasoning:</strong> Document why each threshold was set for future reference</li>
      </ul>

      <h3>Maintenance and Updates</h3>
      <ul>
        <li><strong>Firmware Updates:</strong> Keep device firmware updated to latest version</li>
        <li><strong>Regular Restart:</strong> Restart devices monthly for optimal performance</li>
        <li><strong>Clean Sensors:</strong> Regularly clean device sensors to maintain accuracy</li>
        <li><strong>Battery Checks:</strong> For battery-powered devices, check battery status regularly</li>
        <li><strong>Log Review:</strong> Review activity logs weekly for anomalies</li>
      </ul>

      <h3>Data Management</h3>
      <ul>
        <li><strong>Regular Exports:</strong> Export important data monthly for archival</li>
        <li><strong>Backup Procedures:</strong> Maintain backup copies of critical data</li>
        <li><strong>Data Retention:</strong> Delete old data to keep system performance optimal</li>
        <li><strong>Access Control:</strong> Limit data access to authorized users only</li>
        <li><strong>Audit Trails:</strong> Review activity logs for unauthorized access attempts</li>
      </ul>

      <h3>Team Management</h3>
      <ul>
        <li><strong>Clear Role Assignment:</strong> Assign appropriate roles to team members</li>
        <li><strong>Training:</strong> Provide training to new users on how to use the system</li>
        <li><strong>Documentation:</strong> Maintain documentation for device configurations</li>
        <li><strong>Contact List:</strong> Keep updated contact list of users for alerts</li>
        <li><strong>Incident Response:</strong> Have clear procedures for responding to critical alerts</li>
      </ul>

      <h3>Troubleshooting and Support</h3>
      <ul>
        <li><strong>Document Issues:</strong> Keep detailed notes when issues occur</li>
        <li><strong>Systematic Approach:</strong> Use troubleshooting guides methodically</li>
        <li><strong>Escalation Procedure:</strong> Know when and how to escalate to support</li>
        <li><strong>Proactive Monitoring:</strong> Monitor system health regularly to catch issues early</li>
        <li><strong>Stay Informed:</strong> Keep up with system updates and feature announcements</li>
      </ul>

      <h3>Performance Optimization</h3>
      <ul>
        <li><strong>Device Limit:</strong> Limit 50-100 devices per project for optimal performance</li>
        <li><strong>Reading Frequency:</strong> Don't set update frequency too high (minimum 5 seconds recommended)</li>
        <li><strong>Archive Old Data:</strong> Archive logs older than 1 year to improve dashboard speed</li>
        <li><strong>Filter Views:</strong> Use filters to display only relevant data on dashboard</li>
        <li><strong>Browser Cache:</strong> Clear browser cache occasionally for optimal web interface performance</li>
      </ul>

      <h3>Security Best Practices</h3>
      <ul>
        <li><strong>Strong Passwords:</strong> Use strong, unique passwords for all accounts</li>
        <li><strong>Regular Password Changes:</strong> Change password every 90 days</li>
        <li><strong>Logout:</strong> Always logout when leaving your desk</li>
        <li><strong>Secure WiFi:</strong> Use WPA2 or WPA3 encryption (not open networks)</li>
        <li><strong>Report Suspicious Activity:</strong> Report any suspicious access or activity to admin</li>
      </ul>

      <h3>Key Metrics to Monitor</h3>
      <p>Track these metrics regularly for system health:</p>
      <ul>
        <li>Device uptime percentage (target: 99%+)</li>
        <li>Average response time from sensor to dashboard (should be &lt; 5 seconds)</li>
        <li>Number of false alerts (should decrease after threshold tuning)</li>
        <li>Average WiFi signal strength (should be -70 dBm or stronger)</li>
        <li>Data loss incidents (should be zero or near-zero)</li>
      </ul>
    `,
    readTime: 5,
    tags: ["best-practices", "optimization", "maintenance"],
    category: "Troubleshooting",
    requiredRole: "admin",
  },
]
