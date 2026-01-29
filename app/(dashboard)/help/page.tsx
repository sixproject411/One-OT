'use client'

import { useState } from 'react'
import { HelpCircle, BookOpen, Phone } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { HelpSearch } from './components/help-search'
import { FAQSection } from './components/faq-section'
import { KnowledgeBaseSection } from './components/knowledge-base-section'
import { ContactSection } from './components/contact-section'

export default function HelpPage() {
  const [searchQuery, setSearchQuery] = useState('')

  return (
    <div className="w-full space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.4em] text-muted-foreground">
          Support
        </p>
        <h1 className="text-3xl font-semibold text-foreground sm:text-4xl">
          Help Center
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          Find answers, explore guides, and get support for OT-UPA Insight
        </p>
      </div>

      {/* Search */}
      <div className="max-w-2xl">
        <HelpSearch
          onSearchChange={setSearchQuery}
          placeholder="Search FAQs, articles, and guides..."
        />
      </div>

      {/* Tabs */}
      <Tabs defaultValue="faq" className="w-full">
        <TabsList className="w-full justify-start sm:w-auto grid grid-cols-3 sm:flex sm:gap-2">
          <TabsTrigger value="faq" className="gap-2 flex items-center justify-center sm:justify-start">
            <HelpCircle className="h-4 w-4 hidden sm:block" />
            <span className="text-xs sm:text-sm">FAQ</span>
          </TabsTrigger>
          <TabsTrigger value="knowledge-base" className="gap-2 flex items-center justify-center sm:justify-start">
            <BookOpen className="h-4 w-4 hidden sm:block" />
            <span className="text-xs sm:text-sm">Guides</span>
          </TabsTrigger>
          <TabsTrigger value="contact" className="gap-2 flex items-center justify-center sm:justify-start">
            <Phone className="h-4 w-4 hidden sm:block" />
            <span className="text-xs sm:text-sm">Support</span>
          </TabsTrigger>
        </TabsList>

        {/* FAQ Tab */}
        <TabsContent value="faq" className="space-y-4 mt-6">
          <FAQSection searchQuery={searchQuery} />
        </TabsContent>

        {/* Knowledge Base Tab */}
        <TabsContent value="knowledge-base" className="space-y-4 mt-6">
          <KnowledgeBaseSection searchQuery={searchQuery} />
        </TabsContent>

        {/* Contact Tab */}
        <TabsContent value="contact" className="space-y-4 mt-6">
          <ContactSection />
        </TabsContent>
      </Tabs>
    </div>
  )
}
