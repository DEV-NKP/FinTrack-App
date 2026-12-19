import * as Haptics from 'expo-haptics';
import { Tabs, useRouter } from 'expo-router';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardVisible } from '@/lib/keyboard';
import { usePrefs } from '@/state/prefs';
import { useTheme } from '@/theme/useTheme';
import { Icon } from '@/ui/Icon';

const icon =
  (name: string, nameActive: string) =>
  ({ color, focused }: { color: unknown; focused: boolean }) => (
    <Icon name={focused ? nameActive : name} size={25} color={String(color)} />
  );

/** Tab bar content height. The phone's own navigation bar (gesture pill or 3 buttons) is added below it, like Facebook or YouTube do. */
const BAR = 58;

export default function TabsLayout() {
  const { c } = useTheme();
  const router = useRouter();
  const mode = usePrefs((s) => s.mode);
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardVisible();
  const simple = mode === 'simple';
  const bottom = Math.max(insets.bottom, 6);
  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarHideOnKeyboard: true,
          tabBarActiveTintColor: c.primary,
          tabBarInactiveTintColor: c.textMuted,
          tabBarLabelStyle: { fontSize: 11.5, fontWeight: '600' },
          tabBarStyle: {
            backgroundColor: c.surface,
            borderTopColor: c.border,
            height: BAR + bottom,
            paddingBottom: bottom,
            paddingTop: 6,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{ title: 'Home', tabBarIcon: icon('home-variant-outline', 'home-variant') }}
        />
        <Tabs.Screen
          name="transactions"
          options={{ title: 'Activity', tabBarIcon: icon('swap-vertical', 'swap-vertical-bold') }}
        />
        <Tabs.Screen name="plan" options={{ title: 'Plan', tabBarIcon: icon('target', 'target') }} />
        <Tabs.Screen
          name="reports"
          options={{
            title: 'Reports',
            href: simple ? null : undefined,
            tabBarIcon: icon('chart-box-outline', 'chart-box'),
          }}
        />
        <Tabs.Screen
          name="more"
          options={{ title: 'More', tabBarIcon: icon('view-grid-outline', 'view-grid') }}
        />
      </Tabs>
      {keyboard ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add transaction"
          onPress={() => router.push('/add')}
          // Press and hold: straight into voice entry (it starts listening by itself).
          onLongPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
            router.push('/quick?voice=1' as never);
          }}
          delayLongPress={350}
          accessibilityHint="Press and hold to add by voice"
          style={{
            position: 'absolute',
            right: 20,
            bottom: BAR + bottom + 16,
            width: 62,
            height: 62,
            borderRadius: 31,
            backgroundColor: c.accent,
            alignItems: 'center',
            justifyContent: 'center',
            elevation: 8,
            shadowColor: c.accent,
            shadowOpacity: 0.45,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 5 },
          }}
        >
          <Icon name="plus" size={34} color="#FFFFFF" />
        </Pressable>
      )}
    </>
  );
}
