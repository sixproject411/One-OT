export interface SupportChannel {
  name: string
  icon: string
  description: string
  value: string
}

export interface ContactInfo {
  email: string
  businessHours: string
  channels: SupportChannel[]
}

export const contactData: ContactInfo = {
<<<<<<< HEAD
  email: "sixproject411@gmail.com",
=======
  email: "iwan.dwp@gmail.com",
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  businessHours: "Monday - Friday, 08:00 - 17:00 WIB",
  channels: [
    {
      name: "Email Support",
      icon: "Mail",
      description: "Get support via email",
<<<<<<< HEAD
      value: "sixproject411@gmail.com",
=======
      value: "iwan.dwp@gmail.com",
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
    },
    {
      name: "Business Hours",
      icon: "Clock",
      description: "When we're available",
      value: "Monday - Friday, 08:00 - 17:00 WIB",
    },
    {
      name: "Factory Location",
      icon: "MapPin",
      description: "Visit our office",
      value: "PT. Ultra Prima Abadi, Pandaan, Pasuruan, Indonesia",
    },
  ],
}
