import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Languages, Mail, Phone, ShieldCheck } from 'lucide-react-native';
import { theme } from '@broomup/shared';
import { isArabic, setLanguage, t } from '../src/i18n';
import { backend } from '../src/lib/backend';
import { useStore } from '../src/lib/store';
import { Button, ConceptTag, Text, Tideline } from '../src/components/ui';

const c = theme.colors;

/** Design A1: welcome + sign in (email OTP), UAE PASS concept, guest path. */
export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { refreshSession, online } = useStore();
  const [step, setStep] = useState<'start' | 'email' | 'code'>('start');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sheet, setSheet] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>, onErr?: string) => {
    setBusy(true); setErr(null);
    try { await fn(); } catch (e) { setErr(onErr ?? (e as Error).message); } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.salt }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ backgroundColor: c.ink, paddingTop: insets.top + 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 20 }}>
          <Pressable onPress={() => setLanguage(isArabic() ? 'en' : 'ar')} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', borderWidth: 1, borderColor: c.ink2, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
            <Languages size={14} color={c.foam} />
            <Text style={{ color: '#fff', fontSize: 13 }}>{isArabic() ? 'English' : 'العربية'}</Text>
          </Pressable>
        </View>
        <View style={{ paddingHorizontal: 24, paddingVertical: 28 }}>
          <Text variant="display" style={{ color: '#fff', fontSize: 30, lineHeight: 33 }}>{t('welcome.headline')}</Text>
        </View>
        <Tideline />
      </View>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: c.slate, fontSize: 15 }}>{t('welcome.intro')}</Text>
        {!online && <Text style={{ color: c.warning }}>{t('welcome.offline')}</Text>}

        {step === 'start' && (
          <>
            <Button label={t('welcome.phone')} icon={<Phone size={18} color="#fff" />} onPress={() => setSheet(t('welcome.phoneSoon'))} />
            <Button kind="secondary" label={t('welcome.email')} icon={<Mail size={18} color={c.ink} />} onPress={() => setStep('email')} />
          </>
        )}
        {step === 'email' && (
          <>
            <Text variant="semi">{t('welcome.emailLabel')}</Text>
            <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" style={inputStyle} placeholder="you@example.com" />
            <Button label={busy ? t('welcome.sending') : t('welcome.sendCode')} loading={busy} disabled={!email.includes('@')} onPress={() => run(async () => { await backend.signInWithOtp(email.trim()); setStep('code'); })} />
          </>
        )}
        {step === 'code' && (
          <>
            <Text style={{ color: c.slate }}>{t('welcome.codeSent', { email })}</Text>
            <TextInput value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={10} style={[inputStyle, { letterSpacing: 6, fontSize: 22 }]} placeholder="123456" />
            <Button label={t('welcome.verify')} loading={busy} disabled={code.trim().length < 6} onPress={() => run(async () => { await backend.verifyOtp(email.trim(), code.trim()); await refreshSession(); }, t('welcome.codeError'))} />
          </>
        )}

        <Pressable onPress={() => setSheet(t('welcome.uaepassSheet'))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.mist, borderRadius: 14, padding: 14 }}>
          <ShieldCheck size={18} color={c.slate} />
          <Text style={{ flex: 1 }}>{t('welcome.uaepass')}</Text>
          <ConceptTag />
        </Pressable>
        {err && <Text style={{ color: c.danger }}>{err}</Text>}
        <Pressable onPress={() => run(async () => { await backend.continueAsGuest(); await refreshSession(); })}>
          <Text style={{ color: c.slate, fontSize: 12, textDecorationLine: 'underline' }}>{t('welcome.guest')}</Text>
        </Pressable>
      </ScrollView>

      <Modal transparent visible={!!sheet} animationType="slide" onRequestClose={() => setSheet(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(13,46,54,.4)', justifyContent: 'flex-end' }} onPress={() => setSheet(null)}>
          <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, gap: 16, paddingBottom: insets.bottom + 24 }}>
            <Text>{sheet ?? ''}</Text>
            <Button label={t('welcome.gotIt')} onPress={() => setSheet(null)} />
          </View>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const inputStyle = { borderWidth: 1, borderColor: c.line, borderRadius: 10, padding: 12, backgroundColor: '#fff', fontFamily: theme.fontFamiliesNative.body, fontSize: 16, color: c.ink } as const;
