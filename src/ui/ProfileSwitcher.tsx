import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { activateProfile } from '@/services/profiles';
import { Profile, useSession } from '@/state/session';
import { useTheme } from '@/theme/useTheme';
import { Icon } from './Icon';
import { Button, Divider, T } from './primitives';
import { Sheet } from './sheet';

const PALETTE = ['#2F6BFF', '#FF7A2F', '#22C08A', '#A06BFF', '#E5484D', '#00A2C7'];
const colorOf = (name: string): string =>
  PALETTE[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % PALETTE.length]!;

export function ProfileAvatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <View
      accessibilityLabel={`${name} profile`}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colorOf(name),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <T v="headline" color="#FFFFFF" style={{ fontSize: size * 0.45, lineHeight: size * 0.6 }}>
        {(name.trim()[0] ?? '?').toUpperCase()}
      </T>
    </View>
  );
}

/** Header button: shows who you are tracking and switches profile (= switches Sheet) in one tap. */
export function ProfileButton() {
  const { c } = useTheme();
  const router = useRouter();
  const profiles = useSession((s) => s.profiles);
  const activeId = useSession((s) => s.activeProfileId);
  const [open, setOpen] = useState(false);
  const active = profiles.find((p) => p.id === activeId);
  if (!active) return null;
  const pick = (p: Profile) => {
    setOpen(false);
    activateProfile(p.id);
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Tracking ${active.name}. Switch profile`}
        hitSlop={6}
        onPress={() => setOpen(true)}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <ProfileAvatar name={active.name} size={34} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Whose money?">
        {profiles.map((p, i) => (
          <View key={p.id}>
            {i ? <Divider /> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: p.id === activeId }}
              onPress={() => pick(p)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 }}
            >
              <ProfileAvatar name={p.name} />
              <T v="headline" style={{ flex: 1 }} numberOfLines={1}>
                {p.name}
              </T>
              {p.id === activeId ? <Icon name="check-circle" size={24} color={c.primary} /> : null}
            </Pressable>
          </View>
        ))}
        <Button
          title="Add or manage profiles"
          icon="account-multiple-plus-outline"
          variant="soft"
          onPress={() => {
            setOpen(false);
            router.push('/profiles' as never);
          }}
        />
      </Sheet>
    </>
  );
}
