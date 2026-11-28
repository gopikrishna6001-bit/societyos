import { useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Bell } from 'lucide-react'

import { getUpdates } from '@/lib/api'
import { cn } from '@/lib/utils'

const ADMIN_PAGE: Record<string, string> = {
  notices: '/admin/notices',
  residents: '/admin/residents',
  tickets: '/admin/tickets',
  billing: '/admin/billing',
  bills: '/admin/billing',
  visitors: '/admin/visitors',
  gate: '/admin/visitors',
}

export function UpdatesBell() {
  const menu = useRef<HTMLDetailsElement>(null)
  const updates = useQuery({ queryKey: ['updates'], queryFn: getUpdates, refetchInterval: 60_000 })
  const items = updates.data ?? []

  return (
    <details ref={menu} className="relative">
      <summary
        aria-label={`Updates${items.length ? ` (${items.length})` : ''}`}
        className="border-input hover:bg-accent relative flex size-9 cursor-pointer list-none items-center justify-center rounded-md border [&::-webkit-details-marker]:hidden"
      >
        <Bell className="size-4" />
        {items.length > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-5 rounded-full bg-red-600 px-1 text-center text-[11px] leading-5 font-semibold text-white">
            {items.length}
          </span>
        )}
      </summary>
      <div className="bg-popover text-popover-foreground absolute right-0 z-50 mt-2 max-h-[70vh] w-80 max-w-[90vw] overflow-y-auto rounded-md border p-1 shadow-md">
        <p className="text-muted-foreground px-3 pt-2 pb-1 text-xs font-medium">Updates</p>
        {items.length === 0 && <p className="text-muted-foreground px-3 py-3 text-sm">You're all caught up.</p>}
        {items.map((u) => (
          <Link
            key={u.id}
            to={ADMIN_PAGE[u.screen] ?? '/admin'}
            onClick={() => menu.current?.removeAttribute('open')}
            className="hover:bg-accent block rounded-md px-3 py-2"
          >
            <p className={cn('text-sm font-medium', u.urgent && 'text-red-600 dark:text-red-400')}>{u.title}</p>
            <p className="text-muted-foreground text-xs">{u.detail}</p>
          </Link>
        ))}
      </div>
    </details>
  )
}
