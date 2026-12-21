import { doc, increment, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../config/firebase';

export type BarVote = 'up' | 'down';
export type BarVoteSummary = { up: number; down: number };
export type BarVoteState = { summary: BarVoteSummary; vote: BarVote | null };

function validSummary(value: Record<string, unknown>): value is BarVoteSummary {
    return Number.isSafeInteger(value.up) && Number(value.up) >= 0
        && Number.isSafeInteger(value.down) && Number(value.down) >= 0;
}

export function subscribeToBarVotes(barId: string, userId: string | undefined,
    onChange: (state: BarVoteState) => void, onError: (error: Error) => void): () => void {
    let summary: BarVoteSummary | null = null;
    let vote: BarVote | null = null;
    let voteReady = !userId;
    let failed = false;
    const fail = (error: Error) => { failed = true; onError(error); };
    const emit = () => { if (!failed && summary && voteReady) onChange({ summary, vote }); };
    const subscriptions = [onSnapshot(doc(db, 'bars', barId, 'voteStats', 'summary'), snapshot => {
        const data = snapshot.exists() ? snapshot.data() : { up: 0, down: 0 };
        if (!validSummary(data)) { fail(new Error('Invalid bar vote summary')); return; }
        summary = { up: data.up, down: data.down };
        emit();
    }, fail)];
    if (userId) subscriptions.push(onSnapshot(doc(db, 'bars', barId, 'votes', userId), snapshot => {
        const choice = snapshot.exists() ? snapshot.data().choice : null;
        if (choice !== null && choice !== 'up' && choice !== 'down') { fail(new Error('Invalid bar vote')); return; }
        vote = choice;
        voteReady = true;
        emit();
    }, fail));
    return () => subscriptions.forEach(unsubscribe => unsubscribe());
}

export async function saveBarVote(barId: string, userId: string, choice: BarVote | null): Promise<void> {
    const barRef = doc(db, 'bars', barId);
    const voteRef = doc(db, 'bars', barId, 'votes', userId);
    const statsRef = doc(db, 'bars', barId, 'voteStats', 'summary');
    await runTransaction(db, async transaction => {
        const [bar, previous] = await Promise.all([
            transaction.get(barRef), transaction.get(voteRef),
        ]);
        if (!bar.exists()) throw new Error('Aquest local ja no està disponible.');
        if (bar.data().ownerId === userId) throw new Error('No pots votar el teu propi bar.');
        if (bar.data().isTestData === true) throw new Error('No es pot votar en un local de prova.');
        const oldChoice = previous.exists() ? previous.data().choice : null;
        if (oldChoice !== null && oldChoice !== 'up' && oldChoice !== 'down') throw new Error('Invalid existing bar vote');
        if (oldChoice === choice) return;
        if (choice === null) transaction.delete(voteRef);
        else transaction.set(voteRef, { choice, updatedAt: serverTimestamp() });
        transaction.set(statsRef, {
            up: increment(Number(choice === 'up') - Number(oldChoice === 'up')),
            down: increment(Number(choice === 'down') - Number(oldChoice === 'down')),
            updatedAt: serverTimestamp(),
        }, { merge: true });
    });
}
