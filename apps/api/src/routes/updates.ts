import { Hono } from 'hono'
import { and, count, desc, eq, gt, inArray, isNull, lt, notExists, or, sql } from 'drizzle-orm'
import {
  apartments,
  maintenanceBills,
  maintenanceTickets,
  noticeReads,
  notices,
  payments,
  residencies,
  users,
  visitorEntries,
} from '@sabha/db'
import { withDb, withAuth, requireAuth } from '../middleware'
import type { AppEnv } from '../types'

// What's new or due for the signed-in user, derived from live data so items
// clear themselves once a notice is read, a bill is paid or a visitor handled.
export type Update = { id: string; title: string; detail: string; at: string | null; screen: string; urgent?: boolean }

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const day = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export const updateRoutes = new Hono<AppEnv>()
updateRoutes.use('*', withDb, withAuth, requireAuth)

updateRoutes.get('/', async (c) => {
  const db = c.get('db')
  const userId = c.get('userId')!
  const role = c.get('userRole')
  const now = new Date()
  const items: Update[] = []

  const unread = await db
    .select({ id: notices.id, title: notices.title, at: notices.publishedAt, priority: notices.priority })
    .from(notices)
    .where(and(
      gt(notices.publishedAt, new Date(now.getTime() - 30 * 86_400_000)),
      or(isNull(notices.expiresAt), gt(notices.expiresAt, now)),
      notExists(db.select({ id: noticeReads.id }).from(noticeReads)
        .where(and(eq(noticeReads.noticeId, notices.id), eq(noticeReads.userId, userId)))),
    ))
    .orderBy(desc(notices.publishedAt))
    .limit(20)
  for (const n of unread) {
    items.push({ id: `notice:${n.id}`, title: n.title, detail: 'New notice', at: n.at.toISOString(), screen: 'notices', urgent: n.priority === 'URGENT' })
  }

  const homes = (await db.select({ id: residencies.apartmentId }).from(residencies)
    .where(and(eq(residencies.userId, userId), isNull(residencies.endDate)))).map((r) => r.id)

  if (homes.length) {
    const paid = db.select({ billId: payments.billId, amount: sql<number>`sum(${payments.amount})`.as('amount') })
      .from(payments).groupBy(payments.billId).as('paid')
    const dues = await db
      .select({ id: maintenanceBills.id, title: maintenanceBills.title, total: maintenanceBills.totalAmount, dueDate: maintenanceBills.dueDate, paid: paid.amount })
      .from(maintenanceBills)
      .leftJoin(paid, eq(paid.billId, maintenanceBills.id))
      .where(and(inArray(maintenanceBills.apartmentId, homes), inArray(maintenanceBills.status, ['ISSUED', 'PARTIALLY_PAID'])))
    for (const b of dues) {
      const overdue = !!b.dueDate && b.dueDate < now
      items.push({
        id: `due:${b.id}`,
        title: `${rupees(b.total - Number(b.paid ?? 0))} due · ${b.title}`,
        detail: b.dueDate ? `${overdue ? 'Overdue since' : 'Due by'} ${day(b.dueDate)}` : 'Payment due',
        at: b.dueDate?.toISOString() ?? null,
        screen: 'bills',
        urgent: overdue,
      })
    }

    const waiting = await db.select({ id: visitorEntries.id, name: visitorEntries.visitorName, at: visitorEntries.createdAt })
      .from(visitorEntries)
      .where(and(inArray(visitorEntries.apartmentId, homes), eq(visitorEntries.status, 'PENDING')))
    for (const v of waiting) {
      items.push({ id: `visitor:${v.id}`, title: `${v.name} is waiting at the gate`, detail: 'Approve or deny', at: v.at.toISOString(), screen: 'visitors', urgent: true })
    }
  }

  if (role === 'GUARD') {
    const approved = await db
      .select({ id: visitorEntries.id, name: visitorEntries.visitorName, tower: apartments.tower, no: apartments.apartmentNo, at: visitorEntries.createdAt })
      .from(visitorEntries)
      .innerJoin(apartments, eq(apartments.id, visitorEntries.apartmentId))
      .where(eq(visitorEntries.status, 'APPROVED'))
    for (const v of approved) {
      items.push({ id: `gate:${v.id}`, title: `${v.name} approved for ${v.tower}-${v.no}`, detail: 'Let them in', at: v.at.toISOString(), screen: 'gate' })
    }
  }

  if (role === 'STAFF') {
    const assigned = await db.select({ id: maintenanceTickets.id, title: maintenanceTickets.title, at: maintenanceTickets.createdAt })
      .from(maintenanceTickets)
      .where(and(eq(maintenanceTickets.assignedTo, userId), inArray(maintenanceTickets.status, ['OPEN', 'IN_PROGRESS'])))
    for (const t of assigned) {
      items.push({ id: `ticket:${t.id}`, title: t.title, detail: 'Assigned to you', at: t.at.toISOString(), screen: 'tickets' })
    }
  }

  if (role === 'ADMIN') {
    const [[pending], [open], [overdue]] = await Promise.all([
      db.select({ n: count() }).from(users).where(eq(users.status, 'PENDING')),
      db.select({ n: count() }).from(maintenanceTickets).where(eq(maintenanceTickets.status, 'OPEN')),
      db.select({ n: count() }).from(maintenanceBills)
        .where(and(inArray(maintenanceBills.status, ['ISSUED', 'PARTIALLY_PAID']), lt(maintenanceBills.dueDate, now))),
    ])
    const at = now.toISOString()
    if (pending.n) items.push({ id: 'admin:pending', title: `${plural(pending.n, 'new account')} waiting for approval`, detail: 'Approve and assign a flat', at, screen: 'residents' })
    if (open.n) items.push({ id: 'admin:tickets', title: `${plural(open.n, 'open maintenance request')}`, detail: 'Assign or update', at, screen: 'tickets' })
    if (overdue.n) items.push({ id: 'admin:overdue', title: `${plural(overdue.n, 'overdue bill')}`, detail: 'Past due date and not fully paid', at, screen: 'billing', urgent: true })
  }

  return c.json(items)
})
