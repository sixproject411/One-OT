export interface FAQItem {
  id: string
  question: string
  answer: string
  tags: string[]
  requiredRole: 'user' | 'admin'
}

export const faqData: FAQItem[] = [
  // General & Onboarding (3 items)
  {
    id: "faq-001",
    question: "What is OT-UPA Insight?",
    answer: "OT-UPA Insight is an IoT monitoring and control portal designed for PT. Ultra Prima Abadi's Pandaan Factory. It provides real-time visibility of equipment and machinery, automated alerts for anomalies, and centralized management of IoT devices across the factory. The system enables data-driven decision making and improves operational efficiency.",
    tags: ["general", "about", "getting-started"],
    requiredRole: "user",
  },
  {
    id: "faq-002",
    question: "How do I get started with OT-UPA Insight?",
    answer: "To get started, log in with your account credentials at the login page. Once logged in, you'll see your projects on the dashboard. If you don't have an account, contact your administrator. Next, familiarize yourself with the main dashboard, explore your projects, and add devices to start monitoring. Check out the Knowledge Base for detailed guides.",
    tags: ["general", "getting-started"],
    requiredRole: "user",
  },
  {
    id: "faq-003",
    question: "What are the different user roles?",
    answer: "OT-UPA Insight has three main user roles: Plant Workers (view status, acknowledge alerts), Supervisors (monitor performance, generate reports, manage alerts), and Engineers (configure settings, add devices, system administration). Your role determines what features and data you can access. Contact your administrator if you need role adjustments.",
    tags: ["general", "users", "account"],
    requiredRole: "user",
  },

  // Device Management (4 items)
  {
    id: "faq-004",
    question: "What devices are supported?",
    answer: "OT-UPA Insight supports various IoT devices including Tray Watcher devices for tracking production trays, Energy Monitoring devices for power consumption analysis, Cooler Monitor devices for temperature control, and Biscuit Counter devices for production counting. All devices must be WiFi-enabled and compatible with Firebase connectivity. Check the Knowledge Base for a complete list of supported devices.",
    tags: ["devices", "hardware"],
    requiredRole: "admin",
  },
  {
    id: "faq-005",
    question: "How do I add a device to my project?",
    answer: "To add a device: 1) Go to your project dashboard, 2) Click the 'Add Device' button, 3) Enter the device name and select the device type, 4) Configure the WiFi settings on the device (SSID, password), 5) Click 'Connect' and follow the on-screen instructions. The device will appear in your project once it successfully connects to Firebase.",
    tags: ["devices", "configuration", "setup"],
    requiredRole: "admin",
  },
  {
    id: "faq-006",
    question: "Why is my device offline?",
<<<<<<< HEAD
    answer: "A device going offline can be due to: 1) WiFi connection loss - check the device's WiFi network, 2) Power issues - ensure the device is powered on, 3) Network problems - verify your factory WiFi is working, 4) Firebase connection issues - check your internet connection. Try restarting the device or checking the device logs. If the problem persists, contact support at sixproject411@gmail.com.",
=======
    answer: "A device going offline can be due to: 1) WiFi connection loss - check the device's WiFi network, 2) Power issues - ensure the device is powered on, 3) Network problems - verify your factory WiFi is working, 4) Firebase connection issues - check your internet connection. Try restarting the device or checking the device logs. If the problem persists, contact support at iwan.dwp@gmail.com.",
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
    tags: ["devices", "troubleshooting", "connectivity"],
    requiredRole: "admin",
  },
  {
    id: "faq-007",
    question: "Can I configure device settings remotely?",
    answer: "Yes! Once a device is connected, you can configure many settings remotely through the web interface. This includes alert thresholds, sampling intervals, and other device parameters. Some devices may require physical configuration for security reasons. Changes take effect immediately after the device receives and applies them.",
    tags: ["devices", "configuration"],
    requiredRole: "admin",
  },

  // Monitoring & Alerts (3 items)
  {
    id: "faq-008",
    question: "How do monitoring alerts work?",
    answer: "Alerts are triggered when device readings exceed configured thresholds. For example, if a temperature sensor reads above 40°C and your threshold is set to 35°C, an alert will be triggered. You can see alerts on the dashboard and in the Activity log. Different alert types (Power Pulse, Temperature, etc.) have different configurations. All alerts are logged for audit purposes.",
    tags: ["monitoring", "alerts", "features"],
    requiredRole: "admin",
  },
  {
    id: "faq-009",
    question: "Can I customize alert thresholds?",
    answer: "Yes! Engineers and Supervisors can customize alert thresholds for each device. Go to the device settings in your project, find the alert configuration section, and set your desired thresholds. You can set different thresholds for different time periods or alert levels (critical, warning, info). Changes apply immediately to new readings.",
    tags: ["monitoring", "alerts", "configuration"],
    requiredRole: "admin",
  },
  {
    id: "faq-010",
    question: "How do I view activity logs?",
    answer: "To view activity logs, click on the 'Activity' menu item in the sidebar. You'll see a table of all activities including device status changes, configuration updates, and alert triggers. You can search, filter, and paginate through the logs. Admins can see all activities across all users, while regular users see only their own activities. Each log entry includes timestamp, user, action, and details.",
    tags: ["monitoring", "logs", "features"],
    requiredRole: "admin",
  },

  // Data & Account (3 items)
  {
    id: "faq-011",
    question: "Can I export my data?",
    answer: "Yes! You can export project data and activity logs to Excel or JSON format. Go to your project or the Activity page, and click the 'Export' button. Choose your desired format and download the file. Exported data includes all relevant information like timestamps, device readings, and metadata. Export functionality is available to Supervisors and Engineers by default.",
    tags: ["data", "export", "features"],
    requiredRole: "user",
  },
  {
    id: "faq-012",
    question: "How do I reset my password?",
    answer: "To reset your password: 1) Go to the login page and click 'Forgot Password', 2) Enter your email address, 3) Check your email for a reset link, 4) Click the link and enter your new password, 5) Log in with your new credentials. If you don't receive the email, check your spam folder or contact your administrator.",
    tags: ["account", "security", "password"],
    requiredRole: "user",
  },
  {
    id: "faq-013",
    question: "Can I share a project with other users?",
    answer: "Yes! Project admins can add users to projects through the admin panel. Go to Admin > User Management, select the user, and assign them to the desired project with an appropriate role (Worker, Supervisor, or Engineer). Once assigned, the user will see the project on their dashboard. Only project admins can manage user assignments.",
    tags: ["projects", "users", "sharing"],
    requiredRole: "user",
  },

  // Troubleshooting (2 items)
  {
    id: "faq-014",
    question: "What should I do if I see an error message?",
    answer: "Error messages provide valuable information about what went wrong. Read the error message carefully - it usually describes the problem and suggested solutions. Common errors include: 'Device Offline' (check WiFi), 'Connection Timeout' (check internet), 'Invalid Configuration' (check device settings). If the error persists, take note of the exact message and timestamp, then contact support with this information.",
    tags: ["troubleshooting", "errors"],
    requiredRole: "admin",
  },
  {
    id: "faq-015",
    question: "How do I contact support?",
<<<<<<< HEAD
    answer: "For technical support, email us at sixproject411@gmail.com with details about your issue. Include your project name, the device involved (if applicable), a description of the problem, and the timestamp when it occurred. Our team is available Monday to Friday, 08:00 - 17:00 WIB. We'll respond as quickly as possible to help resolve your issue.",
=======
    answer: "For technical support, email us at iwan.dwp@gmail.com with details about your issue. Include your project name, the device involved (if applicable), a description of the problem, and the timestamp when it occurred. Our team is available Monday to Friday, 08:00 - 17:00 WIB. We'll respond as quickly as possible to help resolve your issue.",
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
    tags: ["support", "contact"],
    requiredRole: "admin",
  },
]
