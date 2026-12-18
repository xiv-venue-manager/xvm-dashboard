import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { fetchHelp } from "@/lib/help-reader"
import { HelpBackLink } from "@/components/help-back-link"
import { SiteFooter } from "@/components/site-footer"

interface Article {
  slug: string
  title: string
  summary: string
  body: string
  video_url?: string | null
}

async function getArticle(slug: string): Promise<Article | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null
  const response = await fetchHelp(`entries/${slug}`)
  return response?.ok ? response.json() : null
}

function Inline({ text }: { text: string }) {
  return text.split(/(\*\*[^*]+\*\*)/).map((part, index) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={index}>{part.slice(2, -2)}</strong> : part
  )
}

function Body({ body }: { body: string }) {
  return body.split(/\n{2,}/).map((block, index) =>
    block.startsWith("## ") ? (
      <h2 key={index} className="font-cinzel mt-8 mb-2 text-xl font-semibold">
        {block.slice(3)}
      </h2>
    ) : (
      <p key={index} className="text-muted-foreground mb-4 leading-relaxed">
        <Inline text={block} />
      </p>
    )
  )
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const article = await getArticle((await params).slug)
  return article ? { title: article.title, description: article.summary } : {}
}

export default async function HelpArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const article = await getArticle((await params).slug)
  if (!article) notFound()
  return (
    <div className="min-h-screen">
      <div className="xiv-hero-bg overflow-hidden border-b border-[var(--blue-008)]">
        <div className="container mx-auto max-w-3xl px-4 py-14">
          <HelpBackLink />
          <div className="mb-3 flex items-center gap-2">
            <span className="h-[7px] w-[7px] rotate-45 bg-[rgba(0,180,255,0.7)] shadow-[0_0_10px_rgba(0,180,255,0.5)]" />
            <span className="text-[0.72rem] font-semibold tracking-[0.14em] text-[var(--xiv-blue)] uppercase">Help</span>
          </div>
          <h1 className="font-cinzel xiv-glow-text mb-3 text-4xl font-bold tracking-wide">{article.title}</h1>
          <p className="text-muted-foreground text-lg">{article.summary}</p>
        </div>
      </div>
      <div className="container mx-auto max-w-3xl px-4 py-10">
        {article.video_url && (
          <video
            controls
            preload="metadata"
            src={article.video_url}
            aria-label={`${article.title}, walkthrough video`}
            className="border-border mb-8 w-full rounded-lg border"
          />
        )}
        <Body body={article.body} />
      </div>
      <SiteFooter />
    </div>
  )
}
