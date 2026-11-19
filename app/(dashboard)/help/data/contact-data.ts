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
  email: "sixproject411@gmail.com",
  businessHours: "Monday - Friday, 08:00 - 17:00 WIB",
  channels: [
    {
      name: "Email Support",
      icon: "Mail",
      description: "Get support via email",
      value: "sixproject411@gmail.com",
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
