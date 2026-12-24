import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { colors, radius, shadow, spacing, toneColors, TOUCH, font, type Tone } from './theme';

/** SF Symbol on iOS, Material Symbol on Android/web. */
export type IconName = Extract<SymbolViewProps['name'], object>;

export function Icon({ name, size = 20, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color}
      weight="semibold"
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

export const icons = {
  plus: { ios: 'plus', android: 'add' },
  camera: { ios: 'camera.fill', android: 'photo_camera' },
  gallery: { ios: 'photo.on.rectangle', android: 'image' },
  addPhoto: { ios: 'camera.viewfinder', android: 'add_a_photo' },
  pin: { ios: 'mappin.and.ellipse', android: 'location_on' },
  address: { ios: 'mappin', android: 'location_on' },
  location: { ios: 'location.fill', android: 'my_location' },
  locationOff: { ios: 'location.slash.fill', android: 'location_off' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh' },
  trash: { ios: 'trash', android: 'delete' },
  upload: { ios: 'icloud.and.arrow.up', android: 'cloud_upload' },
  offline: { ios: 'wifi.slash', android: 'wifi_off' },
  warning: { ios: 'exclamationmark.triangle.fill', android: 'warning' },
  info: { ios: 'info.circle.fill', android: 'info' },
  check: { ios: 'checkmark.circle.fill', android: 'check_circle' },
  logo: { ios: 'mappin.circle.fill', android: 'location_on' },
  doc: { ios: 'doc.text', android: 'description' },
  clock: { ios: 'clock', android: 'schedule' },
} satisfies Record<string, IconName>;

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: IconName;
  size?: 'regular' | 'large';
  loading?: boolean;
  disabled?: boolean;
  testID?: string;
  accessibilityHint?: string;
};

const BUTTON_FG = {
  primary: colors.primaryText,
  secondary: colors.primary,
  danger: colors.danger,
  ghost: colors.primary,
} as const;

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  size = 'regular',
  loading,
  disabled,
  testID,
  accessibilityHint,
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const fg = BUTTON_FG[variant];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        size === 'large' && styles.buttonLarge,
        styles[`button_${variant}`],
        pressed && variant === 'primary' && { backgroundColor: colors.primaryPressed },
        pressed && variant !== 'primary' && { backgroundColor: variant === 'danger' ? colors.dangerSoft : colors.primarySoft },
        isDisabled && { opacity: 0.55 },
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={18} color={fg} /> : null}
          <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

type FieldProps = TextInputProps & {
  label: string;
  /** 'section' renders the label like a SectionTitle (for fields that are a form section of their own). */
  labelVariant?: 'field' | 'section';
  error?: string;
  hint?: string;
  counter?: { value: number; max: number };
};

export function TextField({ label, labelVariant = 'field', error, hint, counter, style, onFocus, onBlur, ...props }: FieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      {labelVariant === 'section' ? <SectionTitle>{label}</SectionTitle> : <Text style={styles.label}>{label}</Text>}
      <TextInput
        placeholderTextColor={colors.textSubtle}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        style={[
          styles.input,
          focused && { borderColor: colors.primary, borderWidth: 1.5 },
          !!error && { borderColor: colors.danger, borderWidth: 1.5 },
          style,
        ]}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...props}
      />
      {error || hint || counter ? (
        <View style={styles.fieldFooter}>
          {error ? <InlineError message={error} /> : hint ? <Text style={styles.hint}>{hint}</Text> : <View />}
          {counter ? (
            <Text style={styles.hint}>
              {counter.value}/{counter.max}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function InlineError({ message }: { message: string }) {
  return (
    <View style={styles.inlineError} accessibilityRole="alert">
      <Icon name={icons.warning} size={14} color={colors.danger} />
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

/** Selectable option with an icon on top (used for categories). */
export function OptionTile({
  label,
  icon,
  selected,
  onPress,
  testID,
}: {
  label: string;
  icon: IconName;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, selected && styles.tileSelected, pressed && !selected && { backgroundColor: colors.surfaceMuted }]}>
      <View style={[styles.tileIcon, selected && { backgroundColor: colors.primary }]}>
        <Icon name={icon} size={20} color={selected ? colors.primaryText : colors.primary} />
      </View>
      <Text style={[styles.tileText, selected && { color: colors.primary, fontWeight: '700' }]} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

/** iOS-style segmented control, exposed as a radio group. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: readonly { value: T; label: string; tone: Tone }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}) {
  return (
    <View style={styles.segmented} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.value)}
            style={[styles.segment, selected && styles.segmentSelected]}>
            <View style={[styles.dot, { backgroundColor: toneColors[o.tone].fg }]} />
            <Text style={[styles.segmentText, selected && { color: colors.text, fontWeight: '700' }]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Badge({ label, tone, icon }: { label: string; tone: Tone; icon?: IconName }) {
  const { fg, bg } = toneColors[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon ? <Icon name={icon} size={12} color={fg} /> : <View style={[styles.dot, { backgroundColor: fg }]} />}
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <View style={styles.sectionTitleRow} accessibilityRole="header">
      <Text style={styles.sectionTitle}>{children}</Text>
      {hint ? <Text style={styles.sectionHint}>{hint}</Text> : null}
    </View>
  );
}

function StateIcon({ name, tone }: { name: IconName; tone: Tone }) {
  return (
    <View style={[styles.stateIcon, { backgroundColor: toneColors[tone].bg }]}>
      <Icon name={name} size={32} color={toneColors[tone].fg} />
    </View>
  );
}

export function LoadingState({ message = 'Carregando…' }: { message?: string }) {
  return (
    <View style={styles.center} testID="state-loading">
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.muted}>{message}</Text>
    </View>
  );
}

export function EmptyState({
  title,
  message,
  action,
  icon = icons.doc,
}: {
  title: string;
  message: string;
  action?: ReactNode;
  icon?: IconName;
}) {
  return (
    <View style={styles.center} testID="state-empty">
      <StateIcon name={icon} tone="info" />
      <Text style={styles.stateTitle} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[styles.muted, styles.stateMessage]}>{message}</Text>
      {action ? <View style={styles.stateAction}>{action}</View> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.center} testID="state-error">
      <StateIcon name={icons.warning} tone="danger" />
      <Text style={styles.stateTitle} accessibilityRole="header">
        Algo deu errado
      </Text>
      <Text style={[styles.muted, styles.stateMessage]}>{message}</Text>
      {onRetry ? (
        <View style={styles.stateAction}>
          <Button title="Tentar de novo" variant="secondary" icon={icons.refresh} onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

const BANNER_ICON: Record<'warning' | 'info' | 'danger' | 'offline', IconName> = {
  warning: icons.upload,
  info: icons.info,
  danger: icons.warning,
  offline: icons.offline,
};

export function Banner({
  message,
  tone = 'warning',
  title,
  style,
}: {
  message: string;
  tone?: 'warning' | 'info' | 'danger' | 'offline';
  title?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const palette = tone === 'offline' ? toneColors.neutral : toneColors[tone];
  return (
    <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: palette.bg }, style]}>
      <Icon name={BANNER_ICON[tone]} size={18} color={palette.fg} />
      <View style={{ flex: 1, gap: spacing.xxs }}>
        {title ? <Text style={[styles.bannerTitle, { color: palette.fg }]}>{title}</Text> : null}
        <Text style={[styles.bannerText, { color: tone === 'offline' ? colors.text : palette.fg }]}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  buttonLarge: { minHeight: 54, borderRadius: radius.lg },
  button_primary: { backgroundColor: colors.primary },
  button_secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong },
  button_danger: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.danger },
  button_ghost: { backgroundColor: 'transparent' },
  buttonText: { ...font.body, fontWeight: '600', textAlign: 'center' },

  field: { gap: spacing.xs + 2 },
  label: { ...font.footnote, fontWeight: '600', color: colors.text },
  input: {
    minHeight: TOUCH,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    ...font.body,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  fieldFooter: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  hint: { ...font.footnote, color: colors.textMuted },
  inlineError: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  errorText: { ...font.footnote, color: colors.danger, flexShrink: 1 },

  tile: {
    flexGrow: 1,
    flexBasis: '30%',
    minHeight: 84,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    gap: spacing.sm,
  },
  tileSelected: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primarySoft },
  tileIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileText: { ...font.footnote, color: colors.text, textAlign: 'center', fontWeight: '500' },

  segmented: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    gap: 3,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.xs,
  },
  segmentSelected: { backgroundColor: colors.surface, ...shadow.card },
  segmentText: { ...font.footnote, fontWeight: '600', color: colors.textMuted, flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },

  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  badgeText: { ...font.caption },

  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, ...shadow.card },

  sectionTitleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: spacing.md },
  sectionTitle: { ...font.headline, color: colors.text },
  sectionHint: { ...font.footnote, color: colors.textMuted },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  stateIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  stateTitle: { ...font.title, color: colors.text, textAlign: 'center' },
  stateMessage: { textAlign: 'center', maxWidth: 340 },
  stateAction: { marginTop: spacing.sm, alignSelf: 'stretch', alignItems: 'center' },
  muted: { ...font.callout, color: colors.textMuted },

  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
  },
  bannerTitle: { ...font.footnote, fontWeight: '700' },
  bannerText: { ...font.footnote },
});
