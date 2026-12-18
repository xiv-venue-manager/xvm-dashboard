"use client"

import { useRouter } from "next/navigation"

import { BackLink } from "@/components/back-link"

export function HelpBackLink() {
  const router = useRouter()
  return (
    <BackLink
      to="where you were"
      className="mb-6"
      onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
    />
  )
}
