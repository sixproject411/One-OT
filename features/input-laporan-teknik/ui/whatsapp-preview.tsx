import type { ReactNode } from "react"
import { Paperclip } from "lucide-react"

import { cn } from "@/lib/utils"

interface WhatsAppPreviewProps {
  text: string
}

const PHOTO_LINE = /^(?:📎\s*)?(Foto\b[^:]*):\s+(https?:\/\/\S+)$/i
const BOLD_SEGMENT = /(\*[^*]+\*)/g

function renderInline(text: string): ReactNode[] {
  return text.split(BOLD_SEGMENT).map((part, index) => {
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) {
      return (
        <strong key={index} className="font-semibold text-foreground">
          {part.slice(1, -1)}
        </strong>
      )
    }
    return <span key={index}>{part}</span>
  })
}

/** Merender teks WA yang sudah jadi string menjadi tampilan seperti di aplikasi WA. */
export function WhatsAppPreview({ text }: WhatsAppPreviewProps) {
  return (
    <div className="space-y-0.5 break-words font-sans text-sm leading-relaxed text-foreground">
      {text.split("\n").map((line, index) => {
        if (!line.trim()) return <div key={index} className="h-2.5" />

        const content = line.trimEnd()
        const photo = PHOTO_LINE.exec(content)

        if (photo) {
          return (
            <div key={index} className="pl-4">
              <a
                href={photo[2]}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary transition-colors hover:bg-primary/20 hover:underline"
              >
                <Paperclip className="h-3 w-3" />
                {photo[1]}
              </a>
            </div>
          )
        }

        if (content.startsWith("> ")) {
          return (
            <div
              key={index}
              className="mt-2 border-l-2 border-primary/60 pl-2.5 text-sm font-semibold text-foreground"
            >
              {renderInline(content.slice(2))}
            </div>
          )
        }

        return (
          <div
            key={index}
            className={cn(
              content.startsWith("•") && "pl-4 text-xs text-muted-foreground",
              content.startsWith("↳") && "pl-7 text-xs text-muted-foreground",
              index === 0 && "text-base font-semibold tracking-wide"
            )}
          >
            {renderInline(content)}
          </div>
        )
      })}
    </div>
  )
}
