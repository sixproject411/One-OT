"use client"

import { memo, useEffect, useState } from "react"
import { Check, Copy } from "lucide-react"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"
import rehypeSanitize from "rehype-sanitize"
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter"
import {
  oneDark,
  oneLight,
} from "react-syntax-highlighter/dist/esm/styles/prism"
import { useTheme } from "next-themes"
import type { ComponentPropsWithoutRef } from "react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

interface MarkdownRendererProps {
  content: string
  className?: string
}

type AnchorProps = ComponentPropsWithoutRef<"a"> & { node?: unknown }
type CodeProps = ComponentPropsWithoutRef<"code"> & {
  node?: unknown
  inline?: boolean
}
type PreProps = ComponentPropsWithoutRef<"pre"> & { node?: unknown }
type ListProps = ComponentPropsWithoutRef<"ul"> & { node?: unknown }
type OrderedListProps = ComponentPropsWithoutRef<"ol"> & { node?: unknown }
type BlockquoteProps = ComponentPropsWithoutRef<"blockquote"> & { node?: unknown }
type HrProps = ComponentPropsWithoutRef<"hr"> & { node?: unknown }

interface CodeBlockProps {
  code: string
  language: string
  theme: typeof oneDark
}

function isExternalLink(href?: string) {
  if (!href) return false
  return /^https?:\/\//i.test(href)
}

function CodeBlock({ code, language, theme }: CodeBlockProps) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1500)
    return () => window.clearTimeout(timer)
  }, [copied])

  async function handleCopy() {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="relative max-w-full">
      <div className="absolute right-2 top-2 z-10">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleCopy}
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span className="sr-only">Copy code</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left" sideOffset={6}>
            {copied ? "Copied" : "Copy code"}
          </TooltipContent>
        </Tooltip>
      </div>
      <SyntaxHighlighter
        PreTag="div"
        language={language}
        style={theme}
        wrapLongLines
        customStyle={{
          margin: 0,
          background: "transparent",
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          overflowWrap: "anywhere",
        }}
        codeTagProps={{
          style: {
            fontFamily: "var(--font-mono, ui-monospace)",
          },
        }}
        className="max-w-full rounded-lg border border-border/60 bg-muted/40 p-3 text-[0.85em]"
      >
        {code}
      </SyntaxHighlighter>
    </div>
  )
}

function MarkdownRendererBase({
  content,
  className,
}: MarkdownRendererProps) {
  const { resolvedTheme } = useTheme()
  const codeTheme = resolvedTheme === "dark" ? oneDark : oneLight
  const markdownComponents: Components = {
    a: ({ href, children, ...props }: AnchorProps) => (
      <a
        href={href}
        target={isExternalLink(href) ? "_blank" : undefined}
        rel={isExternalLink(href) ? "noopener noreferrer" : undefined}
        className="underline underline-offset-4"
        {...props}
      >
        {children}
      </a>
    ),
    code: ({ inline, className: codeClassName, children, ...props }: CodeProps) => {
      const match = /language-(\w+)/.exec(codeClassName || "")
      if (inline || !match) {
        return (
          <code
            className={cn(
              "rounded bg-muted px-1 py-0.5 text-[0.85em]",
              codeClassName
            )}
            {...props}
          >
            {children}
          </code>
        )
      }

      const codeValue = String(children).replace(/\n$/, "")
      return (
        <CodeBlock code={codeValue} language={match[1]} theme={codeTheme} />
      )
    },
    pre: ({ children, ...props }: PreProps) => (
      <pre className="overflow-x-auto" {...props}>
        {children}
      </pre>
    ),
    ul: ({ children, ...props }: ListProps) => (
      <ul className="list-disc space-y-1 pl-5" {...props}>
        {children}
      </ul>
    ),
    ol: ({ children, ...props }: OrderedListProps) => (
      <ol className="list-decimal space-y-1 pl-5" {...props}>
        {children}
      </ol>
    ),
    blockquote: ({ children, ...props }: BlockquoteProps) => (
      <blockquote
        className="border-l-2 border-primary/40 pl-4 text-muted-foreground"
        {...props}
      >
        {children}
      </blockquote>
    ),
    hr: (props: HrProps) => <hr className="my-4 border-border/60" {...props} />,
  }

  return (
    <ReactMarkdown
      className={cn("max-w-none", className)}
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeSanitize]}
      skipHtml
      components={markdownComponents}
    >
      {content}
    </ReactMarkdown>
  )
}

const MarkdownRenderer = memo(
  MarkdownRendererBase,
  (prev, next) => prev.content === next.content && prev.className === next.className
)

MarkdownRenderer.displayName = "MarkdownRenderer"

export { MarkdownRenderer }
