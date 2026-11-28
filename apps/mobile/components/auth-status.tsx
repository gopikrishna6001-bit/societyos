import { Link } from 'expo-router'
import { View } from 'react-native'
import { Button } from './ui/button'
import { useState } from 'react'
import { useAuth, signOut, AUTH_ENABLED } from '../lib/auth'

import { Text } from './ui/text'
import { usePushNotifications } from './push-provider'
import { useT } from '../lib/i18n'

export const CLERK_ENABLED = AUTH_ENABLED

export function AuthStatus() {
  const { isLoaded, isSignedIn } = useAuth()
  const push = usePushNotifications()
  const { t } = useT()
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const exit = async () => {
    setBusy(true)
    setError(false)
    try { if (push.status !== 'unavailable') await push.disconnect(); await signOut() }
    catch { setError(true) }
    finally { setBusy(false) }
  }
  if (!isLoaded) return null
  return isSignedIn ? (
    <View className="gap-2">
      {push.status !== 'unavailable' && (
        <Button variant="outline" disabled={push.status === 'busy' || push.status === 'ready'} onPress={() => push.enable()}>
          <Text className="text-sm text-primary">{t(push.status === 'ready' ? 'push.ready' : push.status === 'busy' ? 'push.busy' : 'push.enable')}</Text>
        </Button>
      )}
      {push.status === 'error' && <Text className="text-sm text-destructive">{t('push.failed')}</Text>}
      <Button variant="ghost" disabled={busy} onPress={exit}>
        <Text className="text-base font-semibold text-primary">{busy ? t('common.loading') : t('push.signOut')}</Text>
      </Button>
      {error && <Text className="text-sm text-destructive">{t('push.signOutFailed')}</Text>}
    </View>
  ) : (
    <Link href="/sign-in" asChild>
      <Button size="lg"><Text>{t('nav.signIn')}</Text></Button>
    </Link>
  )
}
