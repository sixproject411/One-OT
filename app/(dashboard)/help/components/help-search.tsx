'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

interface HelpSearchProps {
  onSearchChange: (query: string) => void
  placeholder?: string
}

export function HelpSearch({
  onSearchChange,
  placeholder = 'Search help articles, FAQs...',
}: HelpSearchProps) {
  const [query, setQuery] = useState('')

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setQuery(value)
    onSearchChange(value)
  }

  const handleClear = () => {
    setQuery('')
    onSearchChange('')
  }

  return (
    <div className="w-full space-y-2">
      <div className="relative">
        <Input
          type="search"
          placeholder={placeholder}
          value={query}
          onChange={handleChange}
          className="w-full pl-4 pr-10"
          aria-label="Search help"
        />
        {query && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8"
            onClick={handleClear}
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
      {query && (
        <p className="text-xs text-muted-foreground">
          Searching for: <span className="font-medium">{query}</span>
        </p>
      )}
    </div>
  )
}
