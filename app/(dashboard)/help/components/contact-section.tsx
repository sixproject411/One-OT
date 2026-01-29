'use client'

import { Mail, Clock, MapPin } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { contactData } from '@/app/(dashboard)/help/data/contact-data'

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Mail,
  Clock,
  MapPin,
}

export function ContactSection() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        {contactData.channels.map((channel) => {
          const IconComponent = iconMap[channel.icon]

          return (
            <Card key={channel.name} className="hover:border-primary/50 hover:shadow-md transition-all duration-200">
              <CardHeader className="pb-3">
                <div className="flex items-start gap-3">
                  {IconComponent && (
                    <IconComponent className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                  )}
                  <div className="flex-1">
                    <CardTitle className="text-base">{channel.name}</CardTitle>
                    <CardDescription className="text-xs mt-1">
                      {channel.description}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {channel.icon === 'Mail' ? (
                  <a
                    href={`mailto:${channel.value}`}
                    className="text-sm font-medium text-primary hover:underline break-all"
                  >
                    {channel.value}
                  </a>
                ) : (
                  <p className="text-sm text-foreground leading-relaxed">
                    {channel.value}
                  </p>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      <Card className="bg-muted/50 border-primary/20">
        <CardHeader>
          <CardTitle className="text-base">Response Time</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground leading-relaxed">
            We aim to respond to all inquiries within 24 business hours during our normal business hours. 
            For urgent issues, please mark your email as &quot;URGENT&quot; in the subject line.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
