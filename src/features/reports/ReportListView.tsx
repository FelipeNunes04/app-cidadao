import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { CATEGORY_LABEL, STATUSES, STATUS_LABEL, type LocalReport } from '@/domain/report';
import { Badge, Button, EmptyState, ErrorState, Icon, icons, LoadingState } from '@/ui/components';
import { colors, radius, shadow, spacing, toneColors, font } from '@/ui/theme';

import { CATEGORY_ICON, STATUS_TONE } from './presentation';

export type ListState =
  | { status: 'loading' }
  | { status: 'error'; message: string; onRetry: () => void }
  | { status: 'ready'; reports: LocalReport[] };

type Props = {
  state: ListState;
  refreshing: boolean;
  onRefresh: () => void;
  onOpen: (id: string) => void;
  onCreate: () => void;
  /** Resolves the photo shown on a card (e.g. a signed URL). Defaults to the copy on the device. */
  renderThumbnail?: (report: LocalReport) => ReactNode;
};

const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Presentational list: every screen state is decided from `state`, so it is easy to test. */
export function ReportListView({ state, refreshing, onRefresh, onOpen, onCreate, renderThumbnail }: Props) {
  if (state.status === 'loading') return <LoadingState message="Carregando seus registros…" />;
  if (state.status === 'error') return <ErrorState message={state.message} onRetry={state.onRetry} />;

  if (state.reports.length === 0) {
    return (
      <EmptyState
        icon={icons.pin}
        title="Nenhum registro ainda"
        message="Viu um buraco, um poste apagado ou lixo acumulado? Registre com foto e localização em poucos segundos, mesmo sem internet."
        action={
          <Button title="Registrar problema" icon={icons.plus} size="large" onPress={onCreate} testID="empty-create" />
        }
      />
    );
  }

  return (
    <FlatList
      data={state.reports}
      keyExtractor={(r) => r.id}
      contentContainerStyle={styles.list}
      ListHeaderComponent={<Summary reports={state.reports} />}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      renderItem={({ item }) => (
        <ReportCard
          report={item}
          thumbnail={renderThumbnail?.(item) ?? <ReportThumbnail report={item} uri={item.localPhotoUri} />}
          onPress={() => onOpen(item.id)}
        />
      )}
    />
  );
}

/** One glance at how the user's reports are progressing. */
function Summary({ reports }: { reports: LocalReport[] }) {
  return (
    <View style={styles.summary} accessibilityRole="summary">
      {STATUSES.map((s) => {
        const count = reports.filter((r) => r.status === s).length;
        const tone = toneColors[STATUS_TONE[s]];
        return (
          <View key={s} style={styles.summaryItem} accessible accessibilityLabel={`${count} ${STATUS_LABEL[s]}`}>
            <Text style={[styles.summaryCount, { color: count > 0 ? tone.fg : colors.textMuted }]}>{count}</Text>
            <View style={styles.summaryLabelRow}>
              <View style={[styles.dot, { backgroundColor: tone.fg }]} />
              <Text style={styles.summaryLabel} numberOfLines={1}>
                {STATUS_LABEL[s]}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Photo thumbnail, or the category icon when there is no photo. */
export function ReportThumbnail({ report, uri }: { report: LocalReport; uri: string | null }) {
  return uri ? (
    <Image source={{ uri }} style={styles.thumb} contentFit="cover" transition={150} />
  ) : (
    <View style={[styles.thumb, styles.thumbEmpty]}>
      <Icon name={CATEGORY_ICON[report.category]} size={28} color={colors.primary} />
    </View>
  );
}

function ReportCard({ report, thumbnail, onPress }: { report: LocalReport; thumbnail: ReactNode; onPress: () => void }) {
  const pending = report.syncState === 'pending';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint="Abre o registro para editar"
      accessibilityLabel={[
        CATEGORY_LABEL[report.category],
        report.description,
        STATUS_LABEL[report.status],
        pending ? 'Aguardando envio' : null,
      ]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.surfaceMuted }]}>
      {thumbnail}
      <View style={styles.cardBody}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {CATEGORY_LABEL[report.category]}
          </Text>
          <Text style={styles.date}>{dateFormat.format(new Date(report.createdAt))}</Text>
        </View>
        <Text style={styles.description} numberOfLines={2}>
          {report.description}
        </Text>
        <View style={styles.addressRow}>
          <Icon name={icons.address} size={12} color={colors.textMuted} />
          <Text style={styles.meta} numberOfLines={1}>
            {report.addressText ?? `${report.latitude.toFixed(5)}, ${report.longitude.toFixed(5)}`}
          </Text>
        </View>
        <View style={styles.badges}>
          <Badge label={STATUS_LABEL[report.status]} tone={STATUS_TONE[report.status]} />
          {pending ? <Badge label="Aguardando envio" tone="neutral" icon={icons.upload} /> : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.md, paddingBottom: 120 },
  summary: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    marginBottom: spacing.xs,
    ...shadow.card,
  },
  summaryItem: { flex: 1, alignItems: 'center', gap: spacing.xxs },
  summaryCount: { ...font.title, fontVariant: ['tabular-nums'] },
  summaryLabelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 1 },
  summaryLabel: { ...font.footnote, color: colors.textMuted },
  dot: { width: 7, height: 7, borderRadius: 4 },
  card: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    ...shadow.card,
  },
  thumb: { width: 84, height: 84, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
  thumbEmpty: { backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  cardBody: { flex: 1, gap: spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  title: { ...font.headline, color: colors.text, flex: 1 },
  date: { ...font.footnote, color: colors.textMuted },
  description: { ...font.callout, color: colors.text },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  meta: { ...font.footnote, color: colors.textMuted, flex: 1 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xxs, flexWrap: 'wrap' },
});
