import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import Link from "next/link"
import { Building2, ChevronRight, CircleHelp, ImageOff, MessageSquare, Megaphone, ShieldCheck, SmilePlus, Users, type LucideIcon } from "lucide-react"
import { authOptions } from "@/lib/auth"
import { isPlatformAdmin } from "@/lib/admin-access"

interface AdminPage {
  href: string
  title: string
  description: string
  icon: LucideIcon
}

const ADMIN_PAGES: AdminPage[] = [
  { href: "/admin/announcements", title: "Announcements", description: "Broadcast feature updates and news to all logged-in users.", icon: Megaphone },
  { href: "/admin/feedback", title: "Feedback", description: "Review and manage user feedback submissions.", icon: MessageSquare },
  { href: "/admin/content-reports", title: "Image reports", description: "Reported venue images, hidden until you keep or remove them.", icon: ImageOff },
  { href: "/admin/reaction-role-templates", title: "Reaction Role Templates", description: "The shared catalog every venue picks from under Reaction Roles.", icon: SmilePlus },
  { href: "/admin/help", title: "Help", description: "The answers behind the Frogge helper: write, order and publish them.", icon: CircleHelp },
  { href: "/admin/team", title: "Team", description: "Who is on the Meet the team page, and how they are grouped.", icon: Users },
  { href: "/admin/venues", title: "Venues", description: "Suspend, lift or remove a venue, open a helper session at one, and revoke a key.", icon: Building2 },
]

export default async function AdminHomePage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect("/auth/signin")
  const admin = await isPlatformAdmin(session.user.id)

  return (
    <div className="page-inner max-w-3xl mx-auto">
      <h1 className="page-h1 flex items-center gap-2">
        <ShieldCheck className="h-6 w-6 text-[var(--xiv-blue)]" />
        Admin
      </h1>
      <p className="text-muted-foreground mt-1 mb-8 text-sm">
        {admin
          ? "Platform-wide tools. These need platform admin access."
          : "This page is for platform admins. Ask for an admin account if you need one."}
      </p>

      {admin && <div className="grid gap-3 sm:grid-cols-2">
        {ADMIN_PAGES.map(({ href, title, description, icon: Icon }) => (
          <Link key={href} href={href} className="xiv-card rounded-xl p-5 flex items-start gap-3 transition-colors hover:bg-[var(--blue-007)]">
            <Icon className="h-5 w-5 mt-0.5 shrink-0 text-[var(--xiv-blue)]" />
            <div className="flex-1">
              <p className="font-semibold">{title}</p>
              <p className="text-sm text-muted-foreground mt-0.5">{description}</p>
            </div>
            <ChevronRight className="h-4 w-4 mt-1 shrink-0 text-muted-foreground" />
          </Link>
        ))}
      </div>}
    </div>
  )
}
