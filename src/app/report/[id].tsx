import { router, useLocalSearchParams } from 'expo-router';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { useDeleteReport, useReport, useSaveReport } from '@/features/reports/queries';
import { ReportForm } from '@/features/reports/ReportForm';
import { usePhotoSource } from '@/features/reports/usePhotoSource';
import { Banner, Button, EmptyState, ErrorState, Icon, icons, LoadingState } from '@/ui/components';
import { colors, spacing, font } from '@/ui/theme';

const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function EditReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session!.user.id;
  const report = useReport(id);
  const save = useSaveReport();
  const remove = useDeleteReport();
  const photo = usePhotoSource(report.data);

  if (report.isPending) return <LoadingState />;
  if (report.isError) return <ErrorState message="Não foi possível abrir o registro." onRetry={() => report.refetch()} />;
  if (!report.data || report.data.deletedAt) {
    return <EmptyState title="Registro não encontrado" message="Ele pode ter sido excluído em outro aparelho." />;
  }

  const r = report.data;

  const confirmDelete = () =>
    Alert.alert('Excluir registro?', 'Esta ação não pode ser desfeita.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () => remove.mutate({ id: r.id, userId }, { onSuccess: () => router.back() }),
      },
    ]);

  return (
    <View style={{ flex: 1 }}>
      <ReportForm
        header={
          <View style={{ gap: spacing.md }}>
            {r.syncState === 'pending' ? (
              <Banner
                title="Aguardando envio"
                message={
                  r.lastError
                    ? `Está salvo neste aparelho. Última falha: ${r.lastError}`
                    : 'Está salvo neste aparelho e será enviado assim que houver conexão.'
                }
              />
            ) : null}
            <View style={styles.meta}>
              <Icon name={icons.clock} size={14} color={colors.textMuted} />
              <Text style={styles.metaText}>Registrado em {dateFormat.format(new Date(r.createdAt))}</Text>
            </View>
          </View>
        }
        initialValues={{
          category: r.category,
          description: r.description,
          latitude: r.latitude,
          longitude: r.longitude,
          addressText: r.addressText,
          status: r.status,
          protocolNumber: r.protocolNumber,
        }}
        initialPhotoUri={photo}
        submitLabel="Salvar alterações"
        submitting={save.isPending}
        onSubmit={(values, pickedPhotoUri) =>
          save.mutate(
            { userId, id: r.id, values, pickedPhotoUri },
            {
              onSuccess: () => router.back(),
              onError: (e) => Alert.alert('Não foi possível salvar', e instanceof Error ? e.message : String(e)),
            },
          )
        }
        footer={
          <View style={styles.danger}>
            <Button
              title="Excluir registro"
              variant="danger"
              icon={icons.trash}
              onPress={confirmDelete}
              loading={remove.isPending}
              accessibilityHint="Pede confirmação antes de excluir"
            />
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  metaText: { ...font.footnote, color: colors.textMuted },
  danger: {
    marginTop: spacing.xl,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
  },
});
