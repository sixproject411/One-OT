"use client"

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

function isExternalLink(href?: string) {
  if (!href) return false
  return /^https?:\/\//i.test(href)
}

export function MarkdownRenderer({ content, className }: MarkdownRendererProps) {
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

      return (
        <SyntaxHighlighter
          PreTag="div"
          language={match[1]}
          style={codeTheme}
          customStyle={{
            margin: 0,
            background: "transparent",
          }}
          codeTagProps={{
            style: {
              fontFamily: "var(--font-mono, ui-monospace)",
            },
          }}
          className="rounded-lg border border-border/60 bg-muted/40 p-3 text-[0.85em]"
          {...props}
        >
          {String(children).replace(/\n$/, "")}
        </SyntaxHighlighter>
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
