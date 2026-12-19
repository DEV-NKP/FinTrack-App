import * as Haptics from 'expo-haptics';
import { useRouter, useSegments } from 'expo-router';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleProp,
  Text as RNText,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRefresh } from '@/hooks/useRefresh';
import { KeyboardAvoid, KScrollView } from '@/lib/keyboard';
import { money, MoneyOpts } from '@/lib/format';
import { useFormatPrefs, usePrefs } from '@/state/prefs';
import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Icon, IconBadge } from './Icon';

type Variant = keyof typeof type;
export function T({
  v = 'body',
  muted,
  color,
  style,
  children,
  ...rest
}: {
  v?: Variant;
  muted?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
  children?: React.ReactNode;
  numberOfLines?: number;
}) {
  const { c, scale } = useTheme();
  const t = type[v];
  return (
    <RNText
      {...rest}
      style={[
        { ...t, fontSize: t.fontSize * scale, lineHeight: t.lineHeight * scale },
        { color: color ?? (muted ? c.textMuted : c.text) },
        style,
      ]}
    >
      {children}
    </RNText>
  );
}

const buzz = () => {
  if (usePrefs.getState().haptics) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

export function Card({
  children,
  style,
  onPress,
  tint,
  accentEdge,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  tint?: string;
  accentEdge?: string;
}) {
  const { c, pad } = useTheme();
  const body: ViewStyle = {
    backgroundColor: tint ?? c.surface,
    borderRadius: radius.lg,
    padding: space.lg * pad,
    borderWidth: 1,
    borderColor: c.border,
    ...(accentEdge ? { borderLeftWidth: 4, borderLeftColor: accentEdge } : null),
  };
  if (!onPress) return <View style={[body, style]}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [body, { opacity: pressed ? 0.85 : 1 }, style]}
    >
      {children}
    </Pressable>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  loading,
  style,
  big,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'soft' | 'danger' | 'ghost' | 'accent';
  icon?: string;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  big?: boolean;
}) {
  const { c } = useTheme();
  const bg =
    variant === 'primary'
      ? c.primary
      : variant === 'accent'
        ? c.accent
        : variant === 'danger'
          ? c.expense
          : variant === 'soft'
            ? c.surfaceAlt
            : 'transparent';
  const fg =
    variant === 'primary'
      ? c.onPrimary
      : variant === 'accent' || variant === 'danger'
        ? '#FFFFFF'
        : variant === 'soft'
          ? c.text
          : c.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      disabled={disabled || loading}
      onPress={() => {
        buzz();
        onPress();
      }}
      style={({ pressed }) => [
        {
          backgroundColor: bg,
          borderRadius: radius.lg,
          minHeight: big ? 64 : 48,
          // Comfortable but not wide: several buttons can share a row without their labels being squeezed.
          paddingHorizontal: space.lg,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 8,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={big ? 26 : 20} color={fg} /> : null}
          <T v={big ? 'title' : 'headline'} color={fg} style={{ flexShrink: 1, textAlign: 'center' }}>
            {title}
          </T>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  color,
  size = 24,
}: {
  icon: string;
  onPress: () => void;
  label: string;
  color?: string;
  size?: number;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => {
        buzz();
        onPress();
      }}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? c.surfaceAlt : 'transparent',
      })}
    >
      <Icon name={icon} size={size} color={color ?? c.text} />
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  color,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
  icon?: string;
}) {
  const { c } = useTheme();
  const bg = selected ? (color ?? c.primary) : c.surfaceAlt;
  const fg = selected ? c.onPrimary : c.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={{
        backgroundColor: bg,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: radius.pill,
        minHeight: 38,
        justifyContent: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        maxWidth: '100%',
      }}
    >
      {icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <T v="caption" color={fg} style={{ flexShrink: 1 }}>
        {label}
      </T>
    </Pressable>
  );
}

export function Amount({
  value,
  v = 'headline',
  opts,
  color,
  tone,
  style,
}: {
  value: number;
  v?: Variant;
  opts?: MoneyOpts;
  color?: string;
  tone?: 'auto' | 'income' | 'expense';
  style?: StyleProp<TextStyle>;
}) {
  const f = useFormatPrefs();
  const { c } = useTheme();
  const col =
    color ??
    (tone === 'income'
      ? c.income
      : tone === 'expense'
        ? c.expense
        : tone === 'auto'
          ? value < 0
            ? c.expense
            : c.text
          : c.text);
  return (
    <T v={v} color={col} style={[{ fontVariant: ['tabular-nums'] }, style]}>
      {money(value, f, opts)}
    </T>
  );
}

export function Row({
  title,
  subtitle,
  right,
  rightSub,
  left,
  onPress,
  onLongPress,
  chevron,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  rightSub?: string;
  left?: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  chevron?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${title}${subtitle ? ', ' + subtitle : ''}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingVertical: 12,
        opacity: pressed ? 0.7 : 1,
        minHeight: 58,
      })}
    >
      {left}
      <View style={{ flex: 1 }}>
        <T v="headline" numberOfLines={1}>
          {title}
        </T>
        {subtitle ? (
          <T v="caption" muted numberOfLines={2}>
            {subtitle}
          </T>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {right}
        {rightSub ? (
          <T v="caption" color={c.textMuted}>
            {rightSub}
          </T>
        ) : null}
      </View>
      {chevron ? <Icon name="chevron-right" size={20} color={c.textMuted} /> : null}
    </Pressable>
  );
}
export const Divider = () => {
  const { c } = useTheme();
  return <View style={{ height: 1, backgroundColor: c.border }} />;
};
export { IconBadge };

export function ProgressBar({
  value,
  color,
  status,
}: {
  value: number;
  color?: string;
  status?: 'ok' | 'warn' | 'bad';
}) {
  const { c } = useTheme();
  const col = color ?? (status === 'bad' ? c.expense : status === 'warn' ? c.warn : c.primary);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(Math.min(1, value) * 100) }}
      style={{ height: 8, borderRadius: 4, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}
    >
      <View
        style={{
          width: `${Math.max(0, Math.min(1, value)) * 100}%`,
          height: 8,
          backgroundColor: col,
          borderRadius: 4,
        }}
      />
    </View>
  );
}

export function Banner({
  tone = 'info',
  title,
  body,
  action,
}: {
  tone?: 'info' | 'warn' | 'bad' | 'good';
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  const { c } = useTheme();
  const col = tone === 'bad' ? c.expense : tone === 'warn' ? c.warn : tone === 'good' ? c.income : c.info;
  const icon =
    tone === 'bad'
      ? 'alert-circle-outline'
      : tone === 'warn'
        ? 'alert-outline'
        : tone === 'good'
          ? 'check-circle-outline'
          : 'information-outline';
  return (
    <View
      accessibilityRole="alert"
      style={{
        backgroundColor: col + '1F',
        borderRadius: radius.md,
        padding: space.md,
        flexDirection: 'row',
        gap: space.md,
        alignItems: 'flex-start',
      }}
    >
      <Icon name={icon} size={22} color={col} />
      <View style={{ flex: 1, gap: 4 }}>
        <T v="headline">{title}</T>
        {body ? <T muted>{body}</T> : null}
        {action}
      </View>
    </View>
  );
}

/** Page container. Every page gets the same header: back, title, optional action, and a search button that reaches any feature. */
export function Screen({
  title,
  subtitle,
  action,
  children,
  scroll = true,
  onRefresh,
  refreshing,
  back,
  noSearch,
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  back?: () => void;
  noSearch?: boolean;
}) {
  const { c, pad } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Every page can be pulled down to refresh (like Facebook or Gmail). A page may bring its own `onRefresh`.
  const auto = useRefresh();
  const pull = onRefresh ?? (() => void auto.refresh());
  const pulling = onRefresh ? !!refreshing : auto.refreshing;
  const inTabs = (useSegments()[0] as string | undefined) === '(tabs)';
  // Room under the content: tab bar + floating button on tab pages, otherwise just the phone's navigation bar.
  const bottomPad = inTabs ? 150 + insets.bottom : 40 + insets.bottom;
  const head = title ? (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: space.lg,
        paddingTop: space.sm,
        paddingBottom: space.sm,
        gap: 4,
      }}
    >
      {back ? <IconButton icon="chevron-left" label="Go back" onPress={back} size={28} /> : null}
      <View style={{ flex: 1, paddingLeft: back ? 0 : space.sm }}>
        <T v="title" numberOfLines={1}>
          {title}
        </T>
        {subtitle ? (
          <T v="caption" muted numberOfLines={1}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {action}
      {noSearch ? null : (
        <IconButton icon="magnify" label="Search the app" onPress={() => router.push('/search' as never)} />
      )}
    </View>
  ) : null;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      {head}
      <KeyboardAvoid>
        {scroll ? (
          <KScrollView
            contentContainerStyle={{
              padding: space.lg,
              paddingTop: title ? space.sm : space.lg,
              gap: space.lg * pad,
              paddingBottom: bottomPad,
            }}
            refreshControl={
              <RefreshControl
                refreshing={pulling}
                onRefresh={pull}
                tintColor={c.primary}
                colors={[c.primary]}
                progressBackgroundColor={c.surface}
              />
            }
          >
            {children}
          </KScrollView>
        ) : (
          <View style={{ flex: 1 }}>{children}</View>
        )}
      </KeyboardAvoid>
    </SafeAreaView>
  );
}

export function Skeleton({ h = 80 }: { h?: number }) {
  const { c } = useTheme();
  return <View style={{ height: h, borderRadius: radius.lg, backgroundColor: c.surfaceAlt, opacity: 0.7 }} />;
}
export function EmptyState({
  title,
  body,
  action,
  icon = 'tray-outline',
}: {
  title: string;
  body?: string;
  action?: React.ReactNode;
  icon?: string;
}) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: space.xxl, gap: space.sm }}>
      <IconBadge name={icon} color={c.primary} size={64} />
      <T v="title" style={{ textAlign: 'center' }}>
        {title}
      </T>
      {body ? (
        <T muted style={{ textAlign: 'center' }}>
          {body}
        </T>
      ) : null}
      {action}
    </View>
  );
}
export const SectionTitle = ({
  children,
  action,
  icon,
}: {
  children: string;
  action?: React.ReactNode;
  icon?: string;
}) => {
  const { c } = useTheme();
  return (
    <View
      style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {icon ? <Icon name={icon} size={18} color={c.textMuted} /> : null}
        <T v="headline">{children}</T>
      </View>
      {action}
    </View>
  );
};
export const Pill = ({ label, tone }: { label: string; tone: 'good' | 'warn' | 'bad' | 'info' }) => {
  const { c } = useTheme();
  const col = tone === 'good' ? c.income : tone === 'warn' ? c.warn : tone === 'bad' ? c.expense : c.info;
  return (
    <View
      style={{
        backgroundColor: col + '26',
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: radius.pill,
      }}
    >
      <T v="caption" color={col}>
        {label}
      </T>
    </View>
  );
};
