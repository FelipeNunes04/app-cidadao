import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/AuthProvider';
import { Banner, Button, Card, Icon, icons, TextField, type IconName } from '@/ui/components';
import { colors, radius, shadow, spacing, font } from '@/ui/theme';

const FEATURES: { icon: IconName; text: string }[] = [
  { icon: icons.camera, text: 'Foto e localização em segundos' },
  { icon: icons.offline, text: 'Funciona mesmo sem internet' },
  { icon: icons.doc, text: 'Acompanhe o protocolo até a solução' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError(null);
    setInfo(null);
    if (!EMAIL_RE.test(email.trim())) return setError('Informe um e-mail válido.');
    if (password.length < 8) return setError('A senha precisa ter pelo menos 8 caracteres.');
    setLoading(true);
    try {
      if (mode === 'signIn') {
        await signIn(email, password);
      } else {
        const { needsConfirmation } = await signUp(email, password);
        if (needsConfirmation) {
          setInfo('Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre.');
          setMode('signIn');
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível entrar.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      {/* "padding" on both: on Android 15+ the app is edge-to-edge and the window no longer resizes for the keyboard. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <View style={styles.logo}>
              <Icon name={icons.logo} size={36} color={colors.primaryText} />
            </View>
            <Text style={styles.title} accessibilityRole="header">
              Cidadão Ativo
            </Text>
            <Text style={styles.subtitle}>
              Registre buracos, postes apagados e outros problemas do bairro com foto e localização, e acompanhe o
              protocolo até a prefeitura resolver.
            </Text>
            <View style={styles.features}>
              {FEATURES.map((f) => (
                <View key={f.text} style={styles.feature}>
                  <View style={styles.featureIcon}>
                    <Icon name={f.icon} size={16} color={colors.primary} />
                  </View>
                  <Text style={styles.featureText}>{f.text}</Text>
                </View>
              ))}
            </View>
          </View>

          <Card style={styles.form}>
            <Text style={styles.formTitle} accessibilityRole="header">
              {mode === 'signIn' ? 'Entre na sua conta' : 'Crie sua conta'}
            </Text>
            {error ? <Banner message={error} tone="danger" /> : null}
            {info ? <Banner message={info} tone="info" /> : null}

            <TextField
              label="E-mail"
              testID="login-email"
              value={email}
              onChangeText={setEmail}
              placeholder="voce@exemplo.com"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
            />
            <TextField
              label="Senha"
              testID="login-password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              hint={mode === 'signUp' ? 'Pelo menos 8 caracteres.' : undefined}
              autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
              textContentType={mode === 'signIn' ? 'password' : 'newPassword'}
              returnKeyType="go"
              onSubmitEditing={submit}
            />
            <Button title={mode === 'signIn' ? 'Entrar' : 'Criar conta'} size="large" onPress={submit} loading={loading} />
          </Card>

          <Button
            title={mode === 'signIn' ? 'Não tenho conta' : 'Já tenho conta'}
            variant="ghost"
            onPress={() => {
              setMode(mode === 'signIn' ? 'signUp' : 'signIn');
              setError(null);
            }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.xl },
  hero: { gap: spacing.md },
  logo: {
    width: 64,
    height: 64,
    borderRadius: radius.lg + 2,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.floating,
    shadowOpacity: 0.12,
  },
  title: { ...font.display, color: colors.text },
  subtitle: { ...font.callout, color: colors.textMuted },
  features: { gap: spacing.sm, marginTop: spacing.xs },
  feature: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  featureIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: { ...font.callout, color: colors.text, flex: 1 },
  form: { gap: spacing.lg },
  formTitle: { ...font.headline, color: colors.text },
});
