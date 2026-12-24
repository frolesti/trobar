import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { Review } from '../models/Review';
import { reportReview } from '../services/reviewModerationService';
import { EDITORIAL } from '../theme/editorialTheme';
import Text from './AppText';
import TextInput from './AppInput';
import DecisionButton from './DecisionButton';

export default function ReviewActions({ barId, review, onBlock, disabled }: {
    barId: string; review: Review; onBlock: () => Promise<boolean>; disabled: boolean;
}) {
    const [step, setStep] = useState<'report' | 'block' | null>(null);
    const [reason, setReason] = useState('');
    const [sent, setSent] = useState(false);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');
    const lock = useRef(false);
    const busy = disabled || sending;
    async function send() {
        if (lock.current || busy || !step) return;
        if (step === 'report' && !reason.trim()) return setError('Indica el motiu de la denúncia.');
        lock.current = true;
        setSending(true);
        setError('');
        try {
            if (step === 'block') {
                if (!await onBlock()) setError('No s’ha pogut bloquejar. Torna-ho a provar.');
                return;
            }
            await reportReview(barId, review.id, reason.trim());
            setSent(true);
            setStep(null);
            setReason('');
        } catch {
            setError('No s’ha pogut enviar la denúncia. Torna-ho a provar.');
        } finally {
            lock.current = false;
            setSending(false);
        }
    }
    return <View style={{ gap: 8, marginTop: 12 }}>
        {sent && <Text accessibilityLiveRegion="polite" style={{ color: EDITORIAL.onBackground }}>Denúncia enviada a moderació.</Text>}
        {!step ? <>
            {!sent && <DecisionButton label="Denuncia" context={review.userName} disabled={busy} onPress={() => setStep('report')} />}
            <DecisionButton label="Bloqueja l’autor" context={review.userName} disabled={busy} onPress={() => setStep('block')} />
        </> : <>
            {step === 'report' ? <>
                <Text style={{ color: EDITORIAL.onBackground }}>Motiu de la denúncia (fins a 500 caràcters)</Text>
                <TextInput surface="dark" accessibilityLabel="Motiu de la denúncia" accessibilityHint={error || undefined}
                    aria-invalid={!!error} multiline maxLength={500} value={reason} editable={!busy}
                    onChangeText={value => { setReason(value); setError(''); }}
                    style={{ minHeight: 96, borderWidth: 2, borderColor: EDITORIAL.brandCream, padding: 12, color: EDITORIAL.onBackground }} />
            </> : <Text style={{ color: EDITORIAL.onBackground }}>Deixaràs de veure les ressenyes d’aquest autor a tots els locals. El podràs desbloquejar a «Autors bloquejats».</Text>}
            {!!error && <Text accessibilityRole="alert" style={{ color: EDITORIAL.onBackground }}>{error}</Text>}
            <DecisionButton primary label={sending ? 'Desant…' : step === 'report' ? 'Envia la denúncia' : 'Confirma el bloqueig'} disabled={busy} onPress={send} />
            <DecisionButton label="Cancel·la" disabled={busy} onPress={() => { setStep(null); setError(''); setReason(''); }} />
        </>}
    </View>;
}
