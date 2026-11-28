import { Link, type Href } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'

import { getUpdates } from '../api/client'
import { useAuth } from '../lib/auth'
import { palette } from '../lib/theme'
import { cn } from '../lib/utils'
import { Icon } from './ui/icon'
import { Text } from './ui/text'

const APP_SCREENS = new Set(['notices', 'bills', 'visitors', 'gate', 'tickets'])

// What's new or due for the signed-in member; items clear once handled.
export function UpdatesCard() {
  const { isSignedIn } = useAuth()
  const updates = useQuery({ queryKey: ['updates'], queryFn: getUpdates, refetchInterval: 60_000, enabled: isSignedIn })
  const items = (updates.data ?? []).filter((u) => APP_SCREENS.has(u.screen))
  if (!isSignedIn) return null
  return (
    <View className="gap-3">
      <Text role="heading" className="text-lg font-semibold">
        Updates{items.length ? ` (${items.length})` : ''}
      </Text>
      <View className="overflow-hidden rounded-xl border border-border bg-card">
        {items.length === 0 && (
          <Text className="p-4 text-sm text-muted-foreground">
            {updates.isLoading ? 'Checking for updates…' : "You're all caught up."}
          </Text>
        )}
        {items.map((u, i) => (
          <View key={u.id}>
            {i > 0 && <View className="mx-4 h-px bg-border" />}
            <Link href={`/${u.screen}` as Href} asChild>
              <Pressable accessibilityRole="link" className="flex-row items-center gap-3 p-4 active:bg-secondary">
                <View className="flex-1 gap-1">
                  <Text className={cn('text-base font-semibold', u.urgent && 'text-destructive')}>{u.title}</Text>
                  <Text className="text-xs leading-5 text-muted-foreground">{u.detail}</Text>
                </View>
                <Icon name="chevron" size={17} color={palette.muted} />
              </Pressable>
            </Link>
          </View>
        ))}
      </View>
    </View>
  )
}
