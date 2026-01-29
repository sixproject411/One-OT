import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Clock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { kbData } from '@/app/(dashboard)/help/data/knowledge-base-data'

interface ArticlePageProps {
  params: Promise<{
    slug: string
  }>
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  const { slug } = await params
  const article = kbData.find((item) => item.slug === slug)

  if (!article) {
    notFound()
  }

  return (
    <div className="w-full space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Back button */}
      <Link href="/help">
        <Button variant="ghost" className="pl-0 hover:pl-1 transition-all">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Help Center
        </Button>
      </Link>

      {/* Article container */}
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Article header */}
        <div className="space-y-4">
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold sm:text-4xl text-foreground">
              {article.title}
            </h1>
            <p className="text-base text-muted-foreground">
              {article.description}
            </p>
          </div>

          {/* Article metadata */}
          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground pt-2 border-t">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4" />
              <span>{article.readTime} min read</span>
            </div>
            <Badge variant="secondary">{article.category}</Badge>
          </div>
        </div>

        {/* Article content */}
        <article className="prose dark:prose-invert max-w-none">
          <div
            className="space-y-4 text-muted-foreground leading-relaxed"
            dangerouslySetInnerHTML={{ __html: article.content }}
          />
        </article>

        {/* Tags */}
        <div className="border-t pt-6 space-y-4">
          <p className="text-sm font-medium text-foreground">Tags:</p>
          <div className="flex flex-wrap gap-2">
            {article.tags.map((tag) => (
              <Badge key={tag} variant="outline">
                {tag}
              </Badge>
            ))}
          </div>
        </div>

        {/* Related articles */}
        <div className="border-t pt-6">
          <h3 className="text-base font-semibold mb-4 text-foreground">Continue Reading</h3>
          <div className="grid gap-3">
            {kbData
              .filter((a) => a.category === article.category && a.slug !== article.slug)
              .slice(0, 3)
              .map((relatedArticle) => (
                <Link
                  key={relatedArticle.slug}
                  href={`/help/articles/${relatedArticle.slug}`}
                  className="group block p-3 rounded-lg border border-muted hover:border-primary/50 hover:bg-muted/50 transition-all"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground group-hover:text-primary transition-colors line-clamp-1">
                        {relatedArticle.title}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {relatedArticle.readTime} min read
                      </p>
                    </div>
                    <ArrowLeft className="h-4 w-4 rotate-180 text-muted-foreground group-hover:text-primary transition-colors flex-shrink-0 mt-1" />
                  </div>
                </Link>
              ))}
          </div>
        </div>

        {/* Back to help */}
        <div className="border-t pt-6 text-center">
          <p className="text-sm text-muted-foreground mb-4">
            Need more help? Check out our other resources
          </p>
          <Link href="/help">
            <Button>Back to Help Center</Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
