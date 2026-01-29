'use client'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import { faqData } from '@/app/(dashboard)/help/data/faq-data'
import { useRole } from '@/lib/hooks/use-role'
import { Lock } from 'lucide-react'
import { cn } from '@/lib/utils'

interface FAQSectionProps {
  searchQuery: string
}

export function FAQSection({ searchQuery }: FAQSectionProps) {
  const { role } = useRole()
  
  const isAuthorized = (faq: typeof faqData[0]) => {
    return faq.requiredRole === 'user' || role === 'admin'
  }

  const filteredFAQs = faqData.filter((item) => {
    const query = searchQuery.toLowerCase()
    return (
      item.question.toLowerCase().includes(query) ||
      item.answer.toLowerCase().includes(query) ||
      item.tags.some((tag) => tag.toLowerCase().includes(query))
    )
  })

  return (
    <div className="space-y-4">
      <div className="text-sm text-muted-foreground">
        {filteredFAQs.length} {filteredFAQs.length === 1 ? 'result' : 'results'} found
      </div>

      {filteredFAQs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-muted-foreground/25 bg-muted/30 py-12 text-center">
          <p className="text-muted-foreground">No FAQs found matching your search.</p>
          <p className="text-xs text-muted-foreground/60 mt-2">
            Try different keywords or browse all FAQs below.
          </p>
        </div>
      ) : (
        <Accordion type="single" collapsible className="w-full">
          {filteredFAQs.map((item) => {
            const authorized = isAuthorized(item)
            
            return (
              <AccordionItem key={item.id} value={item.id} className={cn(
                'border-b',
                !authorized && 'opacity-60 bg-muted/30'
              )}>
              <AccordionTrigger className={cn(
                'hover:no-underline py-4 text-left',
                !authorized && 'cursor-not-allowed opacity-75'
              )} disabled={!authorized}>
                <div className="flex items-center gap-2 flex-1 text-left">
                  {!authorized && (
                    <Lock className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  )}
                  <div className="flex flex-col items-start gap-2 flex-1 text-left">
                    <span className={cn(
                      'font-medium leading-tight pr-4',
                      authorized ? 'text-foreground' : 'text-muted-foreground'
                    )}>
                      {item.question}
                    </span>
                    {authorized ? (
                      <div className="flex flex-wrap gap-1">
                        {item.tags.slice(0, 2).map((tag) => (
                          <Badge key={tag} variant="secondary" className="text-xs">
                            {tag}
                          </Badge>
                        ))}
                        {item.tags.length > 2 && (
                          <Badge variant="secondary" className="text-xs">
                            +{item.tags.length - 2}
                          </Badge>
                        )}
                      </div>
                    ) : (
                      <Badge variant="secondary" className="text-xs bg-muted text-muted-foreground">
                        Unavailable
                      </Badge>
                    )}
                  </div>
                </div>
              </AccordionTrigger>
                {authorized && (
                  <AccordionContent className="text-muted-foreground pt-2 pb-4">
                    <p className="leading-relaxed">{item.answer}</p>
                  </AccordionContent>
                )}
              </AccordionItem>
            )
          })}
        </Accordion>
      )}
    </div>
  )
}
