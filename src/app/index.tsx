import { router, Stack } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/AuthProvider';
import { useReports } from '@/features/reports/queries';
import { ReportListView, type ListState } from '@/features/reports/ReportListView';
import { useSync } from '@/sync/SyncProvider';
import { Banner } from '@/ui/components';
import { colors, radius, spacing } from '@/ui/theme';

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
            <Pressable onPress={confirmSignOut} accessibilityRole="button" hitSlop={8}>
              <Text style={{ color: colors.primary, fontSize: 16 }}>Sair</Text>
            </Pressable>
          ),
        }}
      />
      {!isOnline ? (
        <Banner message="Sem internet. Você pode registrar normalmente; enviaremos quando a conexão voltar." />
      ) : pendingCount > 0 && lastError ? (
        <Banner message={lastError} />
      ) : null}

      <ReportListView
        state={state}
        refreshing={isSyncing}
        onRefresh={() => syncNow({ force: true })}
        onOpen={(id) => router.push({ pathname: '/report/[id]', params: { id } })}
        onCreate={() => router.push('/report/new')}
      />

      {state.status === 'ready' && state.reports.length > 0 ? (
        <View style={styles.fabWrap} pointerEvents="box-none">
          <Pressable
            style={({ pressed }) => [styles.fab, pressed && { opacity: 0.8 }]}
            onPress={() => router.push('/report/new')}
            accessibilityRole="button"
            accessibilityLabel="Registrar problema">
            <Text style={styles.fabText}>+ Registrar problema</Text>
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fabWrap: { position: 'absolute', left: 0, right: 0, bottom: spacing.xl, alignItems: 'center' },
  fab: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  fabText: { color: colors.primaryText, fontSize: 16, fontWeight: '700' },
});
