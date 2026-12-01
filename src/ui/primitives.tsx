import * as Haptics from 'expo-haptics';
import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleProp, Text as RNText, TextStyle, View, ViewStyle, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFormatPrefs } from '@/state/prefs';
import { money, MoneyOpts } from '@/lib/format';
import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Variant = keyof typeof type;
export function T({ v = 'body', muted, color, style, children, ...rest }: { v?: Variant; muted?: boolean; color?: string; style?: StyleProp<TextStyle>; children?: React.ReactNode; numberOfLines?: number }) {
  const { c } = useTheme();
  return <RNText {...rest} style={[type[v], { color: color ?? (muted ? c.textMuted : c.text) }, style]}>{children}</RNText>;
}

export function Card({ children, style, onPress, tint }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; tint?: string }) {
  const { c, pad } = useTheme();
  const body: ViewStyle = { backgroundColor: tint ?? c.surface, borderRadius: radius.lg, padding: space.lg * pad, borderWidth: 1, borderColor: c.border };
  if (!onPress) return <View style={[body, style]}>{children}</View>;
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [body, { opacity: pressed ? 0.85 : 1 }, style]}>{children}</Pressable>;
}

export function Button({ title, onPress, variant = 'primary', icon, disabled, loading, style }: {
  title: string; onPress: () => void; variant?: 'primary' | 'soft' | 'danger' | 'ghost'; icon?: string; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const bg = variant === 'primary' ? c.primary : variant === 'danger' ? c.expense : variant === 'soft' ? c.surfaceAlt : 'transparent';
  const fg = variant === 'primary' ? c.onPrimary : variant === 'danger' ? '#FFFFFF' : variant === 'soft' ? c.text : c.primary;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled || loading}
      onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPress(); }}
      style={({ pressed }) => [{ backgroundColor: bg, borderRadius: radius.lg, minHeight: 48, paddingHorizontal: space.xl, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : <T v="headline" color={fg}>{icon ? `${icon}  ${title}` : title}</T>}
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, color }: { label: string; selected?: boolean; onPress?: () => void; color?: string }) {
  const { c } = useTheme();
  const bg = selected ? (color ?? c.primary) : c.surfaceAlt;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!selected }}
      style={{ backgroundColor: bg, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, minHeight: 36, justifyContent: 'center' }}>
      <T v="caption" color={selected ? c.onPrimary : c.text}>{label}</T>
    </Pressable>
  );
}

export function Amount({ value, v = 'headline', opts, color, tone, style }: { value: number; v?: Variant; opts?: MoneyOpts; color?: string; tone?: 'auto' | 'income' | 'expense'; style?: StyleProp<TextStyle> }) {
  const f = useFormatPrefs(); const { c } = useTheme();
  const col = color ?? (tone === 'income' ? c.income : tone === 'expense' ? c.expense : tone === 'auto' ? (value < 0 ? c.expense : c.text) : c.text);
  return <T v={v} color={col} style={[{ fontVariant: ['tabular-nums'] }, style]}>{money(value, f, opts)}</T>;
}

export function Row({ title, subtitle, right, rightSub, left, onPress, onLongPress }: {
  title: string; subtitle?: string; right?: React.ReactNode; rightSub?: string; left?: React.ReactNode; onPress?: () => void; onLongPress?: () => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12, opacity: pressed ? 0.7 : 1, minHeight: 56 })}>
      {left}
      <View style={{ flex: 1 }}>
        <T v="headline" numberOfLines={1}>{title}</T>
        {subtitle ? <T v="caption" muted numberOfLines={1}>{subtitle}</T> : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>{right}{rightSub ? <T v="caption" color={c.textMuted}>{rightSub}</T> : null}</View>
    </Pressable>
  );
}
export const Divider = () => { const { c } = useTheme(); return <View style={{ height: 1, backgroundColor: c.border }} />; };
export const Dot = ({ color, size = 36, label }: { color: string; size?: number; label?: string }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color + '26', alignItems: 'center', justifyContent: 'center' }}>
    <RNText style={{ color, fontWeight: '700', fontSize: size * 0.42 }}>{(label ?? '').slice(0, 1).toUpperCase()}</RNText>
  </View>
);

export function ProgressBar({ value, color, status }: { value: number; color?: string; status?: 'ok' | 'warn' | 'bad' }) {
  const { c } = useTheme();
  const col = color ?? (status === 'bad' ? c.expense : status === 'warn' ? c.warn : c.income);
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(Math.min(1, value) * 100) }}
      style={{ height: 8, borderRadius: 4, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height: 8, backgroundColor: col, borderRadius: 4 }} />
    </View>
  );
}

export function Screen({ title, subtitle, action, children, scroll = true, onRefresh, refreshing, back }: {
  title?: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode; scroll?: boolean; onRefresh?: () => void; refreshing?: boolean; back?: () => void;
}) {
  const { c, pad } = useTheme();
  const head = title ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.md }}>
      <View style={{ flex: 1 }}>
        {back ? <Pressable onPress={back} accessibilityLabel="Back"><T v="caption" color={c.primary}>‹ Back</T></Pressable> : null}
        <T v="title">{title}</T>{subtitle ? <T v="caption" muted>{subtitle}</T> : null}
      </View>
      {action}
    </View>
  ) : null;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      {head}
      {scroll ? (
        <ScrollView contentContainerStyle={{ padding: space.xl, paddingTop: title ? space.sm : space.xl, gap: space.lg * pad, paddingBottom: 120 }} keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.primary} /> : undefined}>
          {children}
        </ScrollView>
      ) : <View style={{ flex: 1 }}>{children}</View>}
    </SafeAreaView>
  );
}

export function Skeleton({ h = 80 }: { h?: number }) { const { c } = useTheme(); return <View style={{ height: h, borderRadius: radius.lg, backgroundColor: c.surfaceAlt }} />; }
export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <View style={{ alignItems: 'center', padding: space.xxl, gap: space.sm }}>
      <T v="title">{title}</T>{body ? <T muted style={{ textAlign: 'center' }}>{body}</T> : null}{action}
    </View>
  );
}
export const SectionTitle = ({ children, action }: { children: string; action?: React.ReactNode }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T v="headline">{children}</T>{action}</View>
);
export const Pill = ({ label, tone }: { label: string; tone: 'good' | 'warn' | 'bad' | 'info' }) => {
  const { c } = useTheme();
  const col = tone === 'good' ? c.income : tone === 'warn' ? c.warn : tone === 'bad' ? c.expense : c.info;
  return <View style={{ backgroundColor: col + '26', paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill }}><T v="caption" color={col}>{label}</T></View>;
};
