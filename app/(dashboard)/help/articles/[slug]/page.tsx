'use client'

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Clock, Lock, AlertCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ArticlePageSkeleton } from '@/components/ui/page-loading'
import { kbData } from '@/app/(dashboard)/help/data/knowledge-base-data'
import { useRole } from '@/lib/hooks/use-role'
import { useEffect, useState } from 'react'

interface ArticlePageProps {
  params: Promise<{
    slug: string
  }>
}

export default function ArticlePage({ params }: ArticlePageProps) {
  const [article, setArticle] = useState<typeof kbData[0] | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const resolveParams = async () => {
      const resolvedParams = await params
      const found = kbData.find((item) => item.slug === resolvedParams.slug)
      
      if (!found) {
        notFound()
      }
      
      setArticle(found)
      setLoading(false)
    }

    resolveParams()
  }, [params])

  if (loading) {
    return <ArticlePageSkeleton />
  }

  if (!article) {
    notFound()
  }

  return <ArticleContent article={article} />
}

function ArticleContent({ article }: { article: typeof kbData[0] }) {
  const { role } = useRole()
  
  const isAuthorized = article.requiredRole === 'user' || role === 'admin'

  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-background py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-width-3xl mx-auto">
          <Link href="/help" className="inline-flex items-center gap-2 text-primary hover:underline mb-8">
            <ArrowLeft className="h-4 w-4" />
            <span className="text-sm font-medium">Back to Help Center</span>
          </Link>

          <Card className="border-destructive/50 bg-destructive/5">
            <CardHeader className="pt-6">
              <div className="flex items-start gap-4">
                <AlertCircle className="h-6 w-6 text-destructive flex-shrink-0 mt-1" />
                <div className="flex-1">
                  <h1 className="text-2xl font-bold text-destructive mb-2">Content Unavailable</h1>
                  <p className="text-destructive/80 text-sm mb-4">
                    This article is not available for your current role.
                  </p>
                </div>
                <Lock className="h-5 w-5 text-destructive flex-shrink-0 mt-1" />
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="bg-background rounded p-3">
                <p className="text-xs text-muted-foreground font-medium">Article:</p>
                <p className="font-semibold text-sm">{article.title}</p>
              </div>
              <p className="text-sm text-muted-foreground">
                Your current role ({role}) does not have access to this content. Please contact your administrator if you believe this is an error.
              </p>
              <Button asChild className="mt-4">
                <Link href="/help">Back to Help Center</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  // Authorized view
  const relatedArticles = kbData
    .filter((item) => item.category === article.category && item.id !== article.id)
    .slice(0, 3)

  return (
    <div className="min-h-screen bg-background py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <Link href="/help" className="inline-flex items-center gap-2 text-primary hover:underline mb-8">
          <ArrowLeft className="h-4 w-4" />
          <span className="text-sm font-medium">Back to Help Center</span>
        </Link>

        {/* Article Header */}
        <div className="mb-8 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="outline">{article.category}</Badge>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              <span>{article.readTime} min read</span>
            </div>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{article.title}</h1>
          <p className="text-lg text-muted-foreground">{article.description}</p>
        </div>

        {/* Article Content */}
        <Card className="mb-8">
          <CardContent className="py-8 prose prose-sm dark:prose-invert max-w-none">
            <div
              dangerouslySetInnerHTML={{ __html: article.content }}
              className="space-y-4"
            />
          </CardContent>
        </Card>

        {/* Tags */}
        <div className="mb-8 space-y-3">
          <p className="text-sm font-medium text-muted-foreground">Tags</p>
          <div className="flex flex-wrap gap-2">
            {article.tags.map((tag) => (
              <Badge key={tag} variant="secondary">
                {tag}
              </Badge>
            ))}
          </div>
        </div>

        {/* Related Articles */}
        {relatedArticles.length > 0 && (
          <div className="space-y-4 pt-8 border-t">
            <h3 className="text-lg font-semibold">Related Articles</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {relatedArticles.map((related) => (
                <Link
                  key={related.id}
                  href={`/help/articles/${related.slug}`}
                  className="group block p-4 rounded-lg border hover:border-primary/50 hover:bg-primary/5 transition-colors"
                >
                  <p className="font-medium text-sm group-hover:text-primary transition-colors line-clamp-2">
                    {related.title}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-1">
                    {related.description}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
