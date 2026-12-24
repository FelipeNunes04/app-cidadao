import { router, Stack } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/AuthProvider';
import { useReports } from '@/features/reports/queries';
import { ReportListView, ReportThumbnail, type ListState } from '@/features/reports/ReportListView';
import { usePhotoSource } from '@/features/reports/usePhotoSource';
import type { LocalReport } from '@/domain/report';
import { useSync } from '@/sync/SyncProvider';
import { Banner, Icon, icons } from '@/ui/components';
import { colors, radius, shadow, spacing, font } from '@/ui/theme';

export default function ReportsScreen() {
  const { session, signOut } = useAuth();
  const userId = session!.user.id;
  const reports = useReports(userId);
  const { isOnline, isSyncing, lastError, syncNow } = useSync();

  const pendingCount = reports.data?.filter((r) => r.syncState === 'pending').length ?? 0;

  const state: ListState = reports.isPending
    ? { status: 'loading' }
    : reports.isError
      ? { status: 'error', message: 'Não foi possível ler os registros do aparelho.', onRetry: () => reports.refetch() }
      : { status: 'ready', reports: reports.data };

  const confirmSignOut = () => {
    const warning =
      pendingCount > 0
        ? `Você tem ${pendingCount} registro(s) ainda não enviados. Se sair agora, eles serão apagados deste aparelho.`
        : 'Seus registros continuam salvos na sua conta.';
    Alert.alert('Sair da conta?', warning, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['bottom']}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={confirmSignOut} accessibilityRole="button" hitSlop={12} style={styles.headerButton}>
              <Text style={styles.headerButtonText}>Sair</Text>
            </Pressable>
          ),
        }}
      />
      {!isOnline ? (
        <Banner
          tone="offline"
          title="Você está sem internet"
          message="Pode registrar normalmente: enviaremos quando a conexão voltar."
          style={styles.banner}
        />
      ) : pendingCount > 0 && lastError ? (
        <Banner title="Envio pendente" message={lastError} style={styles.banner} />
      ) : null}

      <ReportListView
        state={state}
        refreshing={isSyncing}
        onRefresh={() => syncNow({ force: true })}
        onOpen={(id) => router.push({ pathname: '/report/[id]', params: { id } })}
        onCreate={() => router.push('/report/new')}
        renderThumbnail={(r) => <RemoteThumbnail report={r} />}
      />

      {state.status === 'ready' && state.reports.length > 0 ? (
        <View style={styles.fabWrap} pointerEvents="box-none">
          <Pressable
            style={({ pressed }) => [styles.fab, pressed && { backgroundColor: colors.primaryPressed }]}
            onPress={() => router.push('/report/new')}
            accessibilityRole="button"
            accessibilityLabel="Registrar problema">
            <Icon name={icons.plus} size={18} color={colors.primaryText} />
            <Text style={styles.fabText}>Registrar problema</Text>
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

/** Falls back to a signed URL when the photo is not on this device (e.g. after logging in again). */
function RemoteThumbnail({ report }: { report: LocalReport }) {
  return <ReportThumbnail report={report} uri={usePhotoSource(report)} />;
}

const styles = StyleSheet.create({
  headerButton: { minHeight: 44, minWidth: 44, paddingHorizontal: spacing.xs, alignItems: 'center', justifyContent: 'center' },
  headerButtonText: { ...font.body, color: colors.primary, fontWeight: '600' },
  banner: { marginHorizontal: spacing.lg, marginTop: spacing.md },
  fabWrap: { position: 'absolute', left: 0, right: 0, bottom: spacing.lg, alignItems: 'center' },
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 54,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
    ...shadow.floating,
  },
  fabText: { ...font.body, color: colors.primaryText, fontWeight: '700' },
});
