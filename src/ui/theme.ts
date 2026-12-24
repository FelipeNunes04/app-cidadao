import type { TextStyle } from 'react-native';

/**
 * Design tokens. Light mode only (app.json sets userInterfaceStyle "light").
 * Every text/background pair used in the app keeps a contrast ratio of at least 4.5:1.
 */
export const colors = {
  background: '#F4F6F9',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF1F5',
  text: '#101828',
  textMuted: '#526070',
  /** Placeholders and coordinates: still ≥ 4.5:1 on white. */
  textSubtle: '#667284',
  border: '#E1E5EB',
  borderStrong: '#C5CDD8',

  primary: '#1A5FD0',
  primaryPressed: '#154EAD',
  primarySoft: '#E8F0FD',
  primaryText: '#FFFFFF',

  danger: '#B42318',
  dangerSoft: '#FDECEA',
  warning: '#8A4B00',
  warningSoft: '#FFF1DB',
  success: '#13703A',
  successSoft: '#E4F4EA',
  info: '#1A5FD0',
  infoSoft: '#E8F0FD',
  neutral: '#475467',
  neutralSoft: '#EEF1F5',
};

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export const toneColors: Record<Tone, { fg: string; bg: string }> = {
  neutral: { fg: colors.neutral, bg: colors.neutralSoft },
  info: { fg: colors.info, bg: colors.infoSoft },
  success: { fg: colors.success, bg: colors.successSoft },
  warning: { fg: colors.warning, bg: colors.warningSoft },
  danger: { fg: colors.danger, bg: colors.dangerSoft },
};

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

/** Type scale (system font, so it follows Dynamic Type / font scale). */
export const font = {
  display: { fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.5 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22 },
  callout: { fontSize: 15, lineHeight: 20 },
  footnote: { fontSize: 13, lineHeight: 18 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
} satisfies Record<string, TextStyle>;

/** Soft, low elevation for cards and floating actions. */
export const shadow = {
  card: {
    shadowColor: '#101828',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  floating: {
    shadowColor: '#101828',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
};

/** Minimum touch target (Apple HIG 44pt, Material 48dp). */
export const TOUCH = 48;
