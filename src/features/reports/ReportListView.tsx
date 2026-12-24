import { Image } from 'expo-image';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { CATEGORY_LABEL, STATUS_LABEL, type LocalReport } from '@/domain/report';
import { Badge, Button, EmptyState, ErrorState, LoadingState } from '@/ui/components';
import { colors, radius, spacing } from '@/ui/theme';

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
};

const STATUS_TONE = { aberto: 'neutral', protocolado: 'info', resolvido: 'success' } as const;

const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Presentational list: every screen state is decided from `state`, so it is easy to test. */
export function ReportListView({ state, refreshing, onRefresh, onOpen, onCreate }: Props) {
  if (state.status === 'loading') return <LoadingState message="Carregando seus registros…" />;
  if (state.status === 'error') return <ErrorState message={state.message} onRetry={state.onRetry} />;

  if (state.reports.length === 0) {
    return (
      <EmptyState
        title="Nenhum registro ainda"
        message="Viu um buraco, um poste apagado ou lixo acumulado? Registre com foto e localização em poucos segundos, mesmo sem internet."
        action={<Button title="Registrar problema" onPress={onCreate} testID="empty-create" />}
      />
    );
  }

  return (
    <FlatList
      data={state.reports}
      keyExtractor={(r) => r.id}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      renderItem={({ item }) => <ReportCard report={item} onPress={() => onOpen(item.id)} />}
    />
  );
}

function ReportCard({ report, onPress }: { report: LocalReport; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        CATEGORY_LABEL[report.category],
        report.description,
        STATUS_LABEL[report.status],
        report.syncState === 'pending' ? 'Aguardando envio' : null,
      ]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}>
      {report.localPhotoUri ? (
        <Image source={{ uri: report.localPhotoUri }} style={styles.thumb} contentFit="cover" />
      ) : (
        <View style={[styles.thumb, styles.thumbEmpty]}>
          <Text style={styles.thumbText}>sem foto</Text>
        </View>
      )}
      <View style={styles.cardBody}>
        <Text style={styles.title}>{CATEGORY_LABEL[report.category]}</Text>
        <Text style={styles.description} numberOfLines={2}>
          {report.description}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {report.addressText ?? `${report.latitude.toFixed(5)}, ${report.longitude.toFixed(5)}`}
        </Text>
        <View style={styles.badges}>
          <Badge label={STATUS_LABEL[report.status]} tone={STATUS_TONE[report.status]} />
          {report.syncState === 'pending' ? <Badge label="Aguardando envio" tone="warning" /> : null}
          <Text style={styles.meta}>{dateFormat.format(new Date(report.createdAt))}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.md, paddingBottom: 96 },
  card: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  thumb: { width: 72, height: 72, borderRadius: radius.sm },
  thumbEmpty: { backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  thumbText: { color: colors.textMuted, fontSize: 11 },
  cardBody: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  description: { fontSize: 14, color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted },
  badges: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs, flexWrap: 'wrap' },
});
