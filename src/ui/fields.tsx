import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, Switch, TextInput, View, KeyboardTypeOptions } from 'react-native';
import { fmtDate } from '@/lib/format';
import { radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Icon } from './Icon';
import { Button, Chip, Divider, T } from './primitives';
import { Sheet } from './sheet';

const box = (c: ReturnType<typeof useTheme>['c'], error?: boolean) => ({ backgroundColor: c.surfaceAlt, borderRadius: radius.md, paddingHorizontal: space.lg, minHeight: 52, justifyContent: 'center' as const, borderWidth: error ? 1 : 0, borderColor: c.expense });

export function Field({ label, children, error }: { label: string; children: React.ReactNode; error?: string }) {
  return <View style={{ gap: 6 }}><T v="caption" muted>{label}</T>{children}{error ? <T v="caption" color="#E5484D">{error}</T> : null}</View>;
}

export function TextField({ label, value, onChangeText, placeholder, keyboardType, multiline, error, autoCapitalize }: {
  label: string; value: string; onChangeText: (s: string) => void; placeholder?: string; keyboardType?: KeyboardTypeOptions; multiline?: boolean; error?: string; autoCapitalize?: 'none' | 'sentences' | 'words';
}) {
  const { c } = useTheme();
  return (
    <Field label={label} error={error}>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={c.textMuted}
        keyboardType={keyboardType} multiline={multiline} autoCapitalize={autoCapitalize ?? 'sentences'}
        style={[box(c, !!error), { color: c.text, fontSize: 16, paddingVertical: 12, minHeight: multiline ? 88 : 52, textAlignVertical: multiline ? 'top' : 'center' }]} />
    </Field>
  );
}

/** Numeric field that keeps the raw text while typing and emits numbers. `percent` shows/accepts 0-100 but stores 0-1. */
export function NumberField({ label, value, onChange, percent, error, suffix }: { label: string; value: number; onChange: (n: number) => void; percent?: boolean; error?: string; suffix?: string }) {
  const scale = percent ? 100 : 1;
  const show = (n: number) => (n === 0 ? '' : String(+(n * scale).toFixed(4)));
  const [text, setText] = useState(show(value));
  useEffect(() => { if (Number(text || 0) !== +(value * scale).toFixed(4)) setText(show(value)); /* eslint-disable-next-line */ }, [value]);
  return <TextField label={suffix ? `${label} (${suffix})` : label} value={text} keyboardType="decimal-pad" error={error}
    onChangeText={(s) => { const clean = s.replace(/[^0-9.]/g, ''); setText(clean); onChange((Number(clean) || 0) / scale); }} placeholder="0" />;
}

export function SelectField({ label, value, options, onChange, allowEmpty, placeholder, error }: {
  label: string; value: string; options: string[]; onChange: (v: string) => void; allowEmpty?: string; placeholder?: string; error?: string;
}) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <Field label={label} error={error}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value || 'none'}`} onPress={() => setOpen(true)} style={[box(c, !!error), { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
        <T color={value ? c.text : c.textMuted}>{value || placeholder || 'Select'}</T><Icon name="chevron-down" size={20} color={c.textMuted} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
        {allowEmpty !== undefined ? <><Pressable onPress={() => { onChange(''); setOpen(false); }} style={{ paddingVertical: 14 }}><T color={c.textMuted}>{allowEmpty || 'None'}</T></Pressable><Divider /></> : null}
        {options.map((o) => (
          <View key={o}>
            <Pressable accessibilityRole="button" onPress={() => { onChange(o); setOpen(false); }} style={{ paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between' }}>
              <T v={o === value ? 'headline' : 'body'} color={o === value ? c.primary : c.text}>{o}</T>{o === value ? <Icon name="check" size={20} color={c.primary} /> : null}
            </Pressable><Divider />
          </View>
        ))}
      </Sheet>
    </Field>
  );
}

export function DateField({ label, value, onChange, error, optional }: { label: string; value: string; onChange: (iso: string) => void; error?: string; optional?: boolean }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const date = value ? new Date(value + 'T00:00:00') : new Date();
  const pick = (d?: Date) => { if (d) onChange(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); };
  return (
    <Field label={label} error={error}>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={[box(c, !!error), { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
        <T color={value ? c.text : c.textMuted}>{value ? fmtDate(value) : 'Pick a date'}</T>
        {optional && value ? <Pressable accessibilityLabel="Clear date" onPress={() => onChange('')} hitSlop={12}><Icon name="close-circle" size={20} color={c.textMuted} /></Pressable> : <Icon name="calendar-month-outline" size={22} color={c.textMuted} />}
      </Pressable>
      {open && Platform.OS === 'android' ? <DateTimePicker value={date} mode="date" onChange={(e, d) => { setOpen(false); if (e.type === 'set') pick(d); }} /> : null}
      {Platform.OS === 'ios' ? (
        <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
          <DateTimePicker value={date} mode="date" display="inline" onChange={(_, d) => pick(d)} />
          <Button title="Done" onPress={() => setOpen(false)} />
        </Sheet>
      ) : null}
    </Field>
  );
}

export function Segmented<T extends string>({ options, value, onChange, colors }: { options: T[]; value: T; onChange: (v: T) => void; colors?: Partial<Record<T, string>> }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: c.surfaceAlt, borderRadius: radius.lg, padding: 4 }}>
      {options.map((o) => (
        <Pressable key={o} accessibilityRole="tab" accessibilityState={{ selected: o === value }} onPress={() => onChange(o)}
          style={{ flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: o === value ? (colors?.[o] ?? c.primary) : 'transparent' }}>
          <T v="caption" color={o === value ? c.onPrimary : c.textMuted}>{o}</T>
        </Pressable>
      ))}
    </View>
  );
}

export function ChipPicker({ label, value, options, onChange, allowNone, iconFor }: { label: string; value: string; options: string[]; onChange: (v: string) => void; allowNone?: boolean; iconFor?: (o: string) => string }) {
  return (
    <Field label={label}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {allowNone ? <Chip label="Auto" selected={!value} onPress={() => onChange('')} /> : null}
        {options.map((o) => <Chip key={o} label={o} icon={iconFor?.(o)} selected={o === value} onPress={() => onChange(o)} />)}
      </View>
    </Field>
  );
}

export function SwitchRow({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, gap: space.md }}>
      <View style={{ flex: 1 }}><T v="headline">{label}</T>{hint ? <T v="caption" muted>{hint}</T> : null}</View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.primary, false: c.border }} accessibilityLabel={label} />
    </View>
  );
}
