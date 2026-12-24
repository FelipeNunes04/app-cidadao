import { zodResolver } from '@hookform/resolvers/zod';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CATEGORIES,
  CATEGORY_LABEL,
  STATUSES,
  STATUS_LABEL,
  reportFormSchema,
  type ReportFormInput,
  type ReportFormValues,
} from '@/domain/report';
import {
  Button,
  Card,
  Icon,
  icons,
  InlineError,
  OptionTile,
  SectionTitle,
  SegmentedControl,
  TextField,
} from '@/ui/components';
import { colors, radius, spacing, font } from '@/ui/theme';
import { useKeyboardHeight } from '@/ui/useKeyboardHeight';

import { CATEGORY_ICON, STATUS_HINT, STATUS_TONE } from './presentation';
import { useCurrentLocation } from './useCurrentLocation';

type Props = {
  initialValues?: ReportFormInput;
  /** Photo already attached (edit mode). */
  initialPhotoUri?: string | null;
  submitLabel: string;
  submitting: boolean;
  onSubmit: (values: ReportFormValues, pickedPhotoUri?: string) => void;
  /** Rendered above the form, inside the scroll (e.g. a sync banner). */
  header?: React.ReactNode;
  /** Rendered after the last field, inside the scroll (e.g. the delete action). */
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

const DESCRIPTION_MAX = 500;
const STATUS_OPTIONS = STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s], tone: STATUS_TONE[s] }));

export function ReportForm({ initialValues, initialPhotoUri, submitLabel, submitting, onSubmit, header, footer }: Props) {
  const isEdit = !!initialValues;
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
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
    try {
      const result =
        source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (!result.canceled) setPickedPhotoUri(result.assets[0].uri);
    } catch {
      Alert.alert(
        source === 'camera' ? 'Câmera indisponível' : 'Galeria indisponível',
        'Não foi possível abrir. Tente a outra opção.',
      );
    }
  };

  const photoUri = pickedPhotoUri ?? initialPhotoUri ?? null;
  const hasLocation = typeof latitude === 'number' && typeof longitude === 'number';
  const locating = location.state.status === 'locating';

  const photoButtons = (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Button
          title={photoUri ? 'Nova foto' : 'Tirar foto'}
          variant="secondary"
          icon={icons.camera}
          onPress={() => pickPhoto('camera')}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Button title="Da galeria" variant="secondary" icon={icons.gallery} onPress={() => pickPhoto('library')} />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        // iOS insets the scroll view for the keyboard natively; on Android (edge-to-edge,
        // the window does not resize) leave room so the focused field can scroll above it.
        contentContainerStyle={[styles.container, Platform.OS === 'android' && keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets>
        {header}

        <SectionTitle hint="Opcional, mas ajuda muito">Foto</SectionTitle>
        {photoUri ? (
          <>
            <Image
              source={{ uri: photoUri }}
              style={styles.photo}
              contentFit="cover"
              transition={150}
              accessibilityLabel="Foto do problema"
            />
            {photoButtons}
          </>
        ) : (
          <View style={styles.photoEmpty}>
            <View style={styles.photoEmptyRow}>
              <View style={styles.photoEmptyIcon}>
                <Icon name={icons.addPhoto} size={24} color={colors.primary} />
              </View>
              <Text style={styles.photoEmptyText}>Uma foto ajuda a prefeitura a encontrar e entender o problema.</Text>
            </View>
            {photoButtons}
          </View>
        )}

        <SectionTitle>Categoria</SectionTitle>
        <Controller
          control={control}
          name="category"
          render={({ field }) => (
            <View style={styles.tiles} accessibilityRole="radiogroup" accessibilityLabel="Categoria">
              {CATEGORIES.map((c) => (
                <OptionTile
                  key={c}
                  testID={`category-${c}`}
                  label={CATEGORY_LABEL[c]}
                  icon={CATEGORY_ICON[c]}
                  selected={field.value === c}
                  onPress={() => field.onChange(c)}
                />
              ))}
            </View>
          )}
        />
        {errors.category?.message ? <InlineError message={errors.category.message} /> : null}

        <Controller
          control={control}
          name="description"
          render={({ field }) => (
            <TextField
              label="Descrição"
              labelVariant="section"
              testID="report-description"
              placeholder="Ex.: buraco grande na faixa da direita, perto do nº 120"
              multiline
              style={{ minHeight: 96, textAlignVertical: 'top' }}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              maxLength={DESCRIPTION_MAX}
              returnKeyType="done"
              submitBehavior="blurAndSubmit"
              error={errors.description?.message}
              counter={{ value: field.value?.length ?? 0, max: DESCRIPTION_MAX }}
            />
          )}
        />

        <SectionTitle>Localização</SectionTitle>
        <Card style={styles.locationCard}>
          <View style={styles.locationRow}>
            <View
              style={[
                styles.locationIcon,
                hasLocation && !locating && { backgroundColor: colors.successSoft },
                (location.state.status === 'denied' || location.state.status === 'error') && {
                  backgroundColor: colors.dangerSoft,
                },
              ]}>
              {locating ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <Icon
                  name={location.state.status === 'denied' ? icons.locationOff : icons.pin}
                  size={22}
                  color={
                    location.state.status === 'denied' || location.state.status === 'error'
                      ? colors.danger
                      : hasLocation
                        ? colors.success
                        : colors.primary
                  }
                />
              )}
            </View>
            <View style={styles.locationBody} accessibilityLiveRegion="polite">
              {locating ? (
                <>
                  <Text style={styles.locationTitle}>Obtendo localização…</Text>
                  <Text style={styles.locationMeta}>Funciona mesmo sem internet.</Text>
                </>
              ) : hasLocation ? (
                <>
                  <Text style={styles.locationTitle}>{addressText ?? 'Endereço indisponível (sem internet)'}</Text>
                  <Text style={styles.locationMeta}>
                    {latitude.toFixed(5)}, {longitude.toFixed(5)}
                  </Text>
                </>
              ) : location.state.status === 'denied' ? (
                <>
                  <Text style={styles.locationTitle}>Localização bloqueada</Text>
                  <Text style={styles.locationMeta}>Permita o acesso à localização para registrar onde está o problema.</Text>
                </>
              ) : location.state.status === 'error' ? (
                <>
                  <Text style={styles.locationTitle}>Não encontramos sua localização</Text>
                  <Text style={styles.locationMeta}>Confira se a localização do aparelho está ligada e tente de novo.</Text>
                </>
              ) : (
                <Text style={styles.locationTitle}>Sem localização</Text>
              )}
            </View>
          </View>
          {errors.latitude?.message && !hasLocation && !locating ? <InlineError message={errors.latitude.message} /> : null}
          {location.state.status === 'denied' ? (
            <Button title="Abrir ajustes" variant="secondary" onPress={() => void Linking.openSettings()} />
          ) : null}
          {!locating ? (
            <Button
              title={hasLocation ? 'Usar minha localização atual' : 'Obter localização'}
              variant={hasLocation ? 'ghost' : 'secondary'}
              icon={icons.location}
              onPress={captureLocation}
            />
          ) : null}
        </Card>

        <SectionTitle>Andamento</SectionTitle>
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <SegmentedControl
              accessibilityLabel="Andamento"
              options={STATUS_OPTIONS}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
        <Text style={styles.hint}>{STATUS_HINT[status]}</Text>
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

        {footer}
      </ScrollView>

      {/* Stays visible above the keyboard, so the user can save right after typing. */}
      <View
        style={[
          styles.actionBar,
          keyboardHeight > 0
            ? { marginBottom: keyboardHeight, paddingBottom: spacing.md }
            : { paddingBottom: Math.max(insets.bottom, spacing.md) },
        ]}>
        <Button
          title={submitLabel}
          size="large"
          loading={submitting}
          onPress={() => {
            Keyboard.dismiss();
            void handleSubmit((values) => onSubmit(values, pickedPhotoUri))();
          }}
          testID="submit-report"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  row: { flexDirection: 'row', gap: spacing.md, alignSelf: 'stretch' },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted },
  photoEmpty: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  photoEmptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoEmptyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  photoEmptyText: { ...font.footnote, color: colors.textMuted, flex: 1 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  locationCard: { gap: spacing.md, padding: spacing.md },
  locationRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  locationIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationBody: { flex: 1, gap: spacing.xxs },
  locationTitle: { ...font.callout, fontWeight: '600', color: colors.text },
  locationMeta: { ...font.footnote, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  hint: { ...font.footnote, color: colors.textMuted, marginTop: -spacing.xs },
  actionBar: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
