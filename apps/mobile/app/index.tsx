import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { unreadNoticeCount, type User } from '@sabha/shared'
import { Link, Redirect } from 'expo-router'
import { Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { AuthStatus, CLERK_ENABLED } from '../components/auth-status'
import { useT } from '../lib/i18n'
import { palette } from '../lib/theme'
import { cn } from '../lib/utils'
import { Chip } from '../components/ui/chip'
import { Icon, type IconName } from '../components/ui/icon'
import { Text } from '../components/ui/text'
import { Button } from '../components/ui/button'
import { DemoEntry } from '../components/demo-entry'
import { useSession } from '../lib/session'
import { useApiClient } from '../api/context'
import { getMe } from '../api/client'
import { AUTH_ENABLED, useAuth } from '../lib/auth'

type Destination = { href: string; key: string; detail: string; icon: IconName }

const EVERYDAY: Destination[] = [
  { href: '/visitors', key: 'nav.visitors', detail: 'design.visitorsHint', icon: 'people' },
  { href: '/bills', key: 'nav.bills', detail: 'design.billsHint', icon: 'receipt' },
  { href: '/notices', key: 'nav.notices', detail: 'design.noticesHint', icon: 'notice' },
  { href: '/tickets', key: 'nav.maintenance', detail: 'design.maintenanceHint', icon: 'tool' },
]
const HOUSEHOLD: Destination[] = [
  { href: '/my-house-help', key: 'nav.houseHelp', detail: 'design.helpHint', icon: 'heart' },
  { href: '/my-vehicles', key: 'nav.vehicles', detail: 'design.vehiclesHint', icon: 'car' },
  {
    href: '/visitor-history',
    key: 'nav.visitorHistory',
    detail: 'design.historyHint',
    icon: 'history',
  },
  { href: '/profile', key: 'nav.profile', detail: 'design.profileHint', icon: 'home' },
]
const GATE: Destination[] = [
  { href: '/gate', key: 'nav.gate', detail: 'design.gateHint', icon: 'shield' },
  { href: '/vehicle-gate', key: 'nav.vehicleGate', detail: 'design.vehicleGateHint', icon: 'car' },
  { href: '/duty', key: 'nav.duty', detail: 'design.dutyHint', icon: 'clock' },
  { href: '/house-help', key: 'nav.houseHelp', detail: 'design.gateHelpHint', icon: 'people' },
]

function DestinationLink({ item, tile, count }: { item: Destination; tile?: boolean; count?: number }) {
  const { t } = useT()
  return (
    <Link href={item.href} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${t(item.key)}. ${t(item.detail)}`}
        className={cn(
          'gap-3 bg-card p-5 active:bg-secondary',
          tile ? 'flex-1 rounded-xl border border-border' : 'flex-row items-center',
        )}
      >
        <View className="h-11 w-11 items-center justify-center rounded-full bg-secondary">
          <Icon name={item.icon} />
          {!!count && (
            <View className="absolute -right-1 -top-1 min-w-[20px] items-center rounded-full bg-destructive px-1.5">
              <Text className="text-xs font-semibold text-white">{count}</Text>
            </View>
          )}
        </View>
        <View className={cn('gap-1', !tile && 'flex-1')}>
          <Text className="text-base font-semibold">{t(item.key)}</Text>
          <Text className="text-xs leading-5 text-muted-foreground">{t(item.detail)}</Text>
        </View>
        {!tile && <Icon name="chevron" size={17} color={palette.muted} />}
      </Pressable>
    </Link>
  )
}

function Tiles({ items, resident, singleColumn }: { items: Destination[]; resident: boolean; singleColumn: boolean }) {
  const apiClient = useApiClient()
  const notices = useQuery({ queryKey: ['notices'], queryFn: () => apiClient.listNotices() })
  const visitors = useQuery({ queryKey: ['visitors'], queryFn: () => apiClient.listVisitors() })
  const bills = useQuery({ queryKey: ['bills'], queryFn: () => apiClient.listBills(), enabled: resident })
  const counts: Record<string, number> = {
    '/notices': unreadNoticeCount(notices.data ?? []),
    '/visitors': (visitors.data ?? []).filter((v) => v.status === 'PENDING').length,
    '/gate': (visitors.data ?? []).filter((v) => v.status === 'APPROVED').length,
    '/bills': (bills.data ?? []).filter((b) => b.status !== 'CANCELLED' && b.totalAmount > (b.paidAmount ?? 0)).length,
  }
  return [items.slice(0, 2), items.slice(2)].map((row, i) => (
    <View key={i} className={cn('gap-3', !singleColumn && 'flex-row')}>
      {row.map((item) => (
        <DestinationLink key={item.href} item={item} tile count={counts[item.href]} />
      ))}
    </View>
  ))
}

export default function Index() {
  const { t, language, setLanguage } = useT()
  const { mode, demo, openLive } = useSession()
  const [view, setView] = useState<'resident' | 'guard'>('resident')
  const { isLoaded, isSignedIn, userId } = useAuth()
  const signedIn = mode === 'live' && isSignedIn
  const [fetched, setMe] = useState<{ uid: string | null; user: User | null } | null>(null)
  useEffect(() => {
    if (signedIn) getMe().then((user) => setMe({ uid: userId, user }), () => setMe({ uid: userId, user: null }))
  }, [signedIn, userId])
  // Only trust the profile fetched for the account that is signed in right now.
  const loaded = signedIn && fetched?.uid === userId
  const me = loaded ? fetched!.user : null
  // Admins run the society from the web dashboard, as in OpenSociety.
  const toDashboard = me?.status === 'APPROVED' && me.role === 'ADMIN' && Platform.OS === 'web'
  useEffect(() => {
    if (toDashboard) window.location.replace('/admin/')
  }, [toDashboard])
  const fixedView = me?.role === 'GUARD' ? 'guard' : me?.role === 'RESIDENT' ? 'resident' : null
  const { fontScale, width } = useWindowDimensions()
  const singleColumn = fontScale > 1.3 || width < 350
  const role = demo?.role ?? fixedView ?? view
  const items = role === 'resident' ? EVERYDAY : GATE

  if (mode === 'live' && AUTH_ENABLED && isLoaded && !isSignedIn) return <Redirect href="/sign-in" />
  const message = mode === 'live' && AUTH_ENABLED && !isLoaded ? t('common.loading')
    : !signedIn || toDashboard ? null
    : !loaded ? t('common.loading')
    : !me ? 'We could not load your account. Check your connection, then sign in again.'
    : me.status !== 'APPROVED' ? 'Your account is waiting for the society admin to approve it.'
    : me.role === 'STAFF' ? 'Staff accounts have no screens in SABHA. The society admin assigns maintenance work to you.'
    : null
  if (message || toDashboard) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.background }}>
        <View className="flex-1 justify-center gap-4 p-5">
          <Text className="text-center text-base">{toDashboard ? t('common.loading') : message}</Text>
          {loaded && !toDashboard && <AuthStatus />}
        </View>
      </SafeAreaView>
    )
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.background }}>
      <ScrollView contentContainerClassName="gap-7 p-5 pb-8" showsVerticalScrollIndicator={false}>
        <View className="flex-row items-center gap-2.5 pt-2">
          <View className="h-9 w-9 items-center justify-center rounded-full bg-primary">
            <Icon name="home" size={18} color="#FFFFFF" />
          </View>
          <Text className="text-base font-semibold tracking-tight">SABHA</Text>
        </View>
        <View className="gap-3">
          <Text role="heading" className="text-[36px] font-bold leading-[43px] tracking-tight">
            {t(role === 'resident' ? 'design.homeTitle' : 'design.guardTitle')}
          </Text>
          <Text className="text-base leading-6 text-muted-foreground">
            {t(role === 'resident' ? 'design.homeSubtitle' : 'design.guardSubtitle')}
          </Text>
        </View>
        {mode === 'welcome' && (
          <>
            <DemoEntry />
            <Button variant="outline" onPress={openLive}>
              <Text>{t('demo.openLive')}</Text>
            </Button>
          </>
        )}
        {demo && (
          <View className="gap-2 rounded-xl bg-secondary p-5">
            <Text className="text-lg font-semibold">{demo.store.data.society.name}</Text>
            <Text>{t(demo.role === 'resident' ? 'demo.residentIdentity' : 'demo.guardIdentity')}</Text>
            <Text className="text-sm leading-5 text-muted-foreground">{t('demo.roleHint')}</Text>
          </View>
        )}
        {mode === 'live' && !fixedView && (
        <View className="flex-row gap-1 rounded-full bg-secondary p-1">
          {(['resident', 'guard'] as const).map((value) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: view === value }}
              onPress={() => setView(value)}
              className={cn(
                'min-h-[44px] flex-1 items-center justify-center rounded-full px-3 py-2',
                view === value && 'bg-card',
              )}
            >
              <Text
                className={cn(
                  'self-stretch text-center text-sm font-semibold leading-6',
                  view !== value && 'text-muted-foreground',
                )}
              >
                {t(value === 'resident' ? 'design.myHome' : 'design.gateTools')}
              </Text>
            </Pressable>
          ))}
        </View>
        )}
        {mode !== 'welcome' && (
        <>
        <Link href={role === 'resident' ? '/pre-approve' : '/register'} asChild>
          <Pressable
            accessibilityRole="link"
            className="gap-5 rounded-3xl bg-primary p-6 active:opacity-90"
          >
            <View className="flex-row items-center gap-3">
              <View className="h-10 w-10 items-center justify-center rounded-full bg-white/15">
                <Icon name={role === 'resident' ? 'people' : 'shield'} color="#FFFFFF" size={20} />
              </View>
              <Text className="flex-1 text-xs font-semibold uppercase tracking-widest text-white/80">
                {t('design.welcomeLabel')}
              </Text>
            </View>
            <View className="gap-2">
              <Text className="text-[25px] font-semibold leading-8 tracking-tight text-white">
                {t(role === 'resident' ? 'design.inviteTitle' : 'nav.registerVisitor')}
              </Text>
              <Text className="text-sm leading-6 text-white/80">
                {t(role === 'resident' ? 'design.inviteHint' : 'design.registerHint')}
              </Text>
            </View>
            <View className="flex-row items-center justify-between border-t border-white/20 pt-4">
              <Text className="flex-1 text-sm font-semibold text-white">
                {t(role === 'resident' ? 'design.createPass' : 'design.registerAction')}
              </Text>
              <Icon name="arrow" color="#FFFFFF" size={20} />
            </View>
          </Pressable>
        </Link>
        <View className="gap-3">
          <Text role="heading" className="text-lg font-semibold">
            {t('design.everyday')}
          </Text>
          <Tiles items={items} resident={role === 'resident'} singleColumn={singleColumn} />
        </View>
        {role === 'resident' && (
          <View className="gap-3">
            <Text role="heading" className="text-lg font-semibold">
              {t('design.household')}
            </Text>
            <View className="overflow-hidden rounded-xl border border-border bg-card">
              {HOUSEHOLD.map((item, i) => (
                <View key={item.href}>
                  {i > 0 && <View className="mx-5 h-px bg-border" />}
                  <DestinationLink item={item} />
                </View>
              ))}
            </View>
          </View>
        )}
        </>
        )}
        {mode === 'live' && !isSignedIn && <DemoEntry />}
        {mode === 'live' && CLERK_ENABLED && <AuthStatus />}
        <View className="items-center gap-4 pt-1">
          <View className="flex-row flex-wrap justify-center gap-2">
            <Chip label="English" selected={language === 'en'} onPress={() => setLanguage('en')} />
            <Chip label="हिंदी" selected={language === 'hi'} onPress={() => setLanguage('hi')} />
            <Chip label="తెలుగు" selected={language === 'te'} onPress={() => setLanguage('te')} />
          </View>
          <Text className="text-center text-xs text-muted-foreground">{t('design.promise')}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}
