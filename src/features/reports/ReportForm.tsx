import { zodResolver } from '@hookform/resolvers/zod';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Alert, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  CATEGORIES,
  CATEGORY_LABEL,
  STATUSES,
  STATUS_LABEL,
  reportFormSchema,
  type ReportFormInput,
  type ReportFormValues,
} from '@/domain/report';
import { Button, Chip, SectionTitle, TextField } from '@/ui/components';
import { colors, radius, spacing } from '@/ui/theme';

import { useCurrentLocation } from './useCurrentLocation';

type Props = {
  initialValues?: ReportFormInput;
  /** Photo already attached (edit mode). */
  initialPhotoUri?: string | null;
  submitLabel: string;
  submitting: boolean;
  onSubmit: (values: ReportFormValues, pickedPhotoUri?: string) => void;
  footer?: React.ReactNode;
};

const EMPTY: ReportFormInput = {
  category: undefined as unknown as ReportFormInput['category'],
  description: '',
  latitude: undefined as unknown as number,
  longitude: undefined as unknown as number,
  addressText: null,
  status: 'aberto',
  protocolNumber: null,
};

export function ReportForm({ initialValues, initialPhotoUri, submitLabel, submitting, onSubmit, footer }: Props) {
  const isEdit = !!initialValues;
  const [pickedPhotoUri, setPickedPhotoUri] = useState<string | undefined>();
  const location = useCurrentLocation();

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<ReportFormInput, unknown, ReportFormValues>({
    resolver: zodResolver(reportFormSchema),
    defaultValues: initialValues ?? EMPTY,
  });

  // useWatch (not watch) so the React Compiler sees updates.
  const [latitude, longitude, addressText, status] = useWatch({
    control,
    name: ['latitude', 'longitude', 'addressText', 'status'],
  });

  const captureLocation = async () => {
    const result = await location.capture();
    if (!result) return;
    setValue('latitude', result.latitude, { shouldValidate: true });
    setValue('longitude', result.longitude, { shouldValidate: true });
    setValue('addressText', result.addressText);
  };

  // A new report starts by locating the user: that is where the problem is.
  useEffect(() => {
    if (!isEdit) void captureLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickPhoto = async (source: 'camera' | 'library') => {
    Keyboard.dismiss();
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Câmera bloqueada', 'Permita o acesso à câmera nos ajustes, ou escolha uma foto da galeria.');
        return;
      }
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, exif: false };
    const result =
      source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled) setPickedPhotoUri(result.assets[0].uri);
  };

  const photoUri = pickedPhotoUri ?? initialPhotoUri ?? null;
  const hasLocation = typeof latitude === 'number' && typeof longitude === 'number';

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        <SectionTitle>Foto</SectionTitle>
        {photoUri ? <Image source={{ uri: photoUri }} style={styles.photo} contentFit="cover" /> : null}
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Button title={photoUri ? 'Nova foto' : 'Tirar foto'} variant="secondary" onPress={() => pickPhoto('camera')} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Da galeria" variant="secondary" onPress={() => pickPhoto('library')} />
          </View>
        </View>

        <SectionTitle>Categoria</SectionTitle>
        <Controller
          control={control}
          name="category"
          render={({ field }) => (
            <View style={styles.chips} accessibilityRole="radiogroup">
              {CATEGORIES.map((c) => (
                <Chip key={c} label={CATEGORY_LABEL[c]} selected={field.value === c} onPress={() => field.onChange(c)} />
              ))}
            </View>
          )}
        />
        {errors.category ? <Text style={styles.error}>{errors.category.message}</Text> : null}

        <Controller
          control={control}
          name="description"
          render={({ field }) => (
            <TextField
              label="Descrição"
              testID="report-description"
              placeholder="Ex.: buraco grande na faixa da direita, perto do nº 120"
              multiline
              style={{ minHeight: 88, textAlignVertical: 'top' }}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              maxLength={500}
              returnKeyType="done"
              submitBehavior="blurAndSubmit"
              error={errors.description?.message}
            />
          )}
        />

        <SectionTitle>Localização</SectionTitle>
        <View style={styles.locationBox}>
          {location.state.status === 'locating' ? (
            <Text style={styles.muted}>Obtendo localização…</Text>
          ) : hasLocation ? (
            <>
              <Text style={styles.locationText}>{addressText ?? 'Endereço indisponível (sem internet)'}</Text>
              <Text style={styles.muted}>
                {latitude.toFixed(5)}, {longitude.toFixed(5)}
              </Text>
            </>
          ) : (
            <Text style={styles.muted}>Sem localização</Text>
          )}
          {location.state.status === 'denied' ? (
            <Text style={styles.error}>Permita o acesso à localização para registrar onde está o problema.</Text>
          ) : null}
          {location.state.status === 'error' ? <Text style={styles.error}>{location.state.message}</Text> : null}
          {errors.latitude && !hasLocation ? <Text style={styles.error}>{errors.latitude.message}</Text> : null}
          <Button
            title={hasLocation ? 'Usar minha localização atual' : 'Obter localização'}
            variant="secondary"
            loading={location.state.status === 'locating'}
            onPress={captureLocation}
          />
        </View>

        <SectionTitle>Andamento</SectionTitle>
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <View style={styles.chips} accessibilityRole="radiogroup">
              {STATUSES.map((s) => (
                <Chip key={s} label={STATUS_LABEL[s]} selected={field.value === s} onPress={() => field.onChange(s)} />
              ))}
            </View>
          )}
        />
        {status !== 'aberto' ? (
          <Controller
            control={control}
            name="protocolNumber"
            render={({ field }) => (
              <TextField
                label="Protocolo da prefeitura (156)"
                testID="report-protocol"
                placeholder="Ex.: 2026-123456"
                value={field.value ?? ''}
                onChangeText={(t) => field.onChange(t || null)}
                onBlur={field.onBlur}
                maxLength={50}
                autoCapitalize="none"
                returnKeyType="done"
                error={errors.protocolNumber?.message}
              />
            )}
          />
        ) : null}

        <View style={{ height: spacing.md }} />
        <Button
          title={submitLabel}
          loading={submitting}
          onPress={() => {
            Keyboard.dismiss();
            void handleSubmit((values) => onSubmit(values, pickedPhotoUri))();
          }}
          testID="submit-report"
        />
        {footer}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: 48 },
  row: { flexDirection: 'row', gap: spacing.md },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.md, backgroundColor: colors.border },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  locationBox: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  locationText: { fontSize: 15, color: colors.text },
  muted: { color: colors.textMuted, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
});
