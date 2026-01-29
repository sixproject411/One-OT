'use client'

import Link from 'next/link'
import { Clock, ArrowRight, Lock } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { kbData } from '@/app/(dashboard)/help/data/knowledge-base-data'
import { useRole } from '@/lib/hooks/use-role'
import { cn } from '@/lib/utils'

interface KBSectionProps {
  searchQuery: string
}

export function KnowledgeBaseSection({ searchQuery }: KBSectionProps) {
  const { role } = useRole()
  
  const isAuthorized = (article: typeof kbData[0]) => {
    return article.requiredRole === 'user' || role === 'admin'
  }

  const filteredArticles = kbData.filter((item) => {
    const query = searchQuery.toLowerCase()
    return (
      item.title.toLowerCase().includes(query) ||
      item.description.toLowerCase().includes(query) ||
      item.content.toLowerCase().includes(query) ||
      item.tags.some((tag) => tag.toLowerCase().includes(query))
    )
  })

  return (
    <div className="space-y-4">
      <div className="text-sm text-muted-foreground">
        {filteredArticles.length} {filteredArticles.length === 1 ? 'article' : 'articles'} found
      </div>

      {filteredArticles.length === 0 ? (
        <div className="rounded-lg border border-dashed border-muted-foreground/25 bg-muted/30 py-12 text-center">
          <p className="text-muted-foreground">No articles found matching your search.</p>
          <p className="text-xs text-muted-foreground/60 mt-2">
            Try different keywords or browse all articles below.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {filteredArticles.map((article) => {
            const authorized = isAuthorized(article)
            
            return (
              <div key={article.id}>
                <Link
                  href={authorized ? `/help/articles/${article.slug}` : '#'}
                  className={cn('group', !authorized && 'pointer-events-none')}
                >
                  <Card className={cn(
                    'h-full hover:border-primary/50 hover:shadow-md transition-all duration-200 flex flex-col relative',
                    !authorized && 'opacity-60 bg-muted'
                  )}>
                    {!authorized && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/5 rounded-lg z-10 backdrop-blur-sm">
                        <div className="text-center">
                          <Lock className="h-6 w-6 text-muted-foreground mx-auto mb-2" />
                          <p className="text-xs font-semibold text-muted-foreground">Unavailable</p>
                        </div>
                      </div>
                    )}
                    <CardHeader className="pb-3">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-xs">
                            {article.category}
                          </Badge>
                          {!authorized && (
                            <Badge variant="secondary" className="text-xs bg-muted text-muted-foreground">
                              <Lock className="h-3 w-3 mr-1" />
                              Unavailable
                            </Badge>
                          )}
                        </div>
                        <CardTitle className={cn(
                          'text-base line-clamp-2',
                          authorized && 'group-hover:text-primary transition-colors'
                        )}>
                          {article.title}
                        </CardTitle>
                        <CardDescription className="text-sm line-clamp-2">
                          {article.description}
                        </CardDescription>
                      </div>
                    </CardHeader>
                    <CardContent className="flex-1 flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Clock className="h-3.5 w-3.5" />
                          <span>{article.readTime} min read</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {article.tags.slice(0, 2).map((tag) => (
                            <Badge key={tag} variant="secondary" className="text-xs">
                              {tag}
                            </Badge>
                          ))}
                          {article.tags.length > 2 && (
                            <Badge variant="secondary" className="text-xs">
                              +{article.tags.length - 2}
                            </Badge>
                          )}
                        </div>
                      </div>
                      {authorized && (
                        <div className="mt-4 flex items-center gap-2 text-xs font-medium text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                          <span>Read Article</span>
                          <ArrowRight className="h-3 w-3" />
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </Link>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
