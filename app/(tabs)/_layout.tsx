import { Tabs, useRouter } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { useTheme } from '@/theme/useTheme';

const icon = (glyph: string) => ({ color }: { color: unknown }) => <Text style={{ fontSize: 20, color: color as string }}>{glyph}</Text>;

export default function TabsLayout() {
  const { c } = useTheme(); const router = useRouter();
  return (
    <>
      <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.primary, tabBarInactiveTintColor: c.textMuted, tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border } }}>
        <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('⌂') }} />
        <Tabs.Screen name="transactions" options={{ title: 'Activity', tabBarIcon: icon('☰') }} />
        <Tabs.Screen name="plan" options={{ title: 'Plan', tabBarIcon: icon('◎') }} />
        <Tabs.Screen name="reports" options={{ title: 'Reports', tabBarIcon: icon('▥') }} />
        <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: icon('⋯') }} />
      </Tabs>
      <Pressable accessibilityRole="button" accessibilityLabel="Add transaction" onPress={() => router.push('/add')}
        style={{ position: 'absolute', right: 20, bottom: 78, width: 60, height: 60, borderRadius: 30, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } }}>
        <Text style={{ color: c.onPrimary, fontSize: 32, marginTop: -2 }}>+</Text>
      </Pressable>
    </>
  );
}
