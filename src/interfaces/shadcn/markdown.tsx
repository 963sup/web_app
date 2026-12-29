'use client'

import { defaultHighlighter } from '@tanstack/highlight'
import { createTanStackMarkdownHighlighter } from '@tanstack/highlight/markdown'
import { Markdown } from '@tanstack/markdown/react'
import type { ComponentPropsWithoutRef } from 'react'
import { cn } from './utils'

const highlightCode = createTanStackMarkdownHighlighter(defaultHighlighter)

function isSafeHref(href?: string) {
  if (!href) return false
  if (href.startsWith('#') || (href.startsWith('/') && !href.startsWith('//'))) return true
  try {
    const parsed = new URL(href)
    return (
      parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:'
    )
  } catch {
    return false
  }
}

function SafeLink({ href, children, ...props }: ComponentPropsWithoutRef<'a'>) {
  if (!isSafeHref(href)) return <span>{children}</span>
  return (
    <a
      href={href}
      rel={href?.startsWith('http') ? 'noopener noreferrer nofollow' : undefined}
      target={href?.startsWith('http') ? '_blank' : undefined}
      className="text-sky-300 underline-offset-2 hover:underline"
      {...props}
    >
      {children}
    </a>
  )
}

/**
 * Renders untrusted Markdown safely via TanStack Markdown (`allowHtml={false}`)
 * with synchronous syntax highlighting via TanStack Highlight.
 */
export function MarkdownContent({ content, className }: { content: string; className?: string }) {
  return (
    <div
      data-slot="markdown"
      className={cn(
        'grid gap-2 text-sm leading-relaxed break-words text-foreground [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_h3]:text-sm [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-border [&_pre]:bg-muted/60 [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_ul]:list-disc [&_ul]:pl-5',
        className,
      )}
    >
      <Markdown allowHtml={false} highlighter={highlightCode} components={{ a: SafeLink }}>
        {content}
      </Markdown>
    </div>
  )
}
