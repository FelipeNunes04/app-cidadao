import { router } from 'expo-router';
import { Alert } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { useSaveReport } from '@/features/reports/queries';
import { ReportForm } from '@/features/reports/ReportForm';

export default function NewReportScreen() {
  const { session } = useAuth();
  const save = useSaveReport();

  return (
    <ReportForm
      submitLabel="Salvar registro"
      submitting={save.isPending}
      onSubmit={(values, pickedPhotoUri) =>
        save.mutate(
          { userId: session!.user.id, values, pickedPhotoUri },
          {
            onSuccess: () => router.back(),
            onError: (e) => Alert.alert('Não foi possível salvar', e instanceof Error ? e.message : String(e)),
          },
        )
      }
    />
  );
}
