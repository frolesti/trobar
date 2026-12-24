import {
    collection, deleteDoc, doc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp, setDoc,
} from 'firebase/firestore';
import { auth, db } from '../config/firebase';

export type ReviewReport = {
    id: string;
    barId: string;
    reviewId: string;
    authorId: string;
    reason: string;
    comment: string;
};

function viewer() {
    if (!auth.currentUser) throw new Error('Cal iniciar sessió.');
    return auth.currentUser.uid;
}

export async function fetchBlockedReviewers(): Promise<string[]> {
    if (!auth.currentUser) return [];
    const snapshot = await getDocs(collection(db, 'users', viewer(), 'blockedReviewers'));
    return snapshot.docs.map(item => item.id);
}

export async function setReviewerBlocked(userId: string, blocked: boolean): Promise<void> {
    const uid = viewer();
    if (userId === uid) throw new Error('No et pots bloquejar a tu mateix.');
    const ref = doc(db, 'users', uid, 'blockedReviewers', userId);
    if (blocked) await setDoc(ref, { createdAt: serverTimestamp() });
    else await deleteDoc(ref);
}

export async function reportReview(barId: string, reviewId: string, reason: string): Promise<void> {
    const reporterId = viewer();
    if (!reason.trim() || reason.trim().length > 500) throw new Error('Indica un motiu de fins a 500 caràcters.');
    const ref = doc(db, 'bars', barId, 'reviews', reviewId);
    const report = doc(db, 'reviewReports', `${reporterId}:${barId}:${reviewId}`);
    await runTransaction(db, async transaction => {
        const review = (await transaction.get(ref)).data();
        if (!review || review.userId === reporterId) throw new Error('Aquesta ressenya no es pot denunciar.');
        transaction.set(report, {
            reporterId, barId, reviewId, authorId: review.userId, reason: reason.trim(),
            comment: review.comment ?? '', createdAt: serverTimestamp(),
        });
    });
}

export async function fetchReviewReports(): Promise<ReviewReport[]> {
    const snapshot = await getDocs(query(collection(db, 'reviewReports'), orderBy('createdAt'), limit(50)));
    return snapshot.docs.map(item => {
        const { barId, reviewId, authorId, reason, comment } = item.data();
        return { id: item.id, barId, reviewId, authorId, reason, comment };
    });
}

export async function resolveReviewReport(report: ReviewReport, action: 'dismiss' | 'remove' | 'suspend'): Promise<void> {
    const ref = doc(db, 'reviewReports', report.id);
    await runTransaction(db, async transaction => {
        const stored = (await transaction.get(ref)).data();
        if (!stored || stored.barId !== report.barId || stored.reviewId !== report.reviewId ||
            stored.authorId !== report.authorId || stored.comment !== report.comment || stored.reason !== report.reason) {
            throw new Error('La denúncia ha canviat. Actualitza la llista.');
        }
        if (action !== 'dismiss') {
            const reviewRef = doc(db, 'bars', report.barId, 'reviews', report.reviewId);
            const current = (await transaction.get(reviewRef)).data();
            if (current && (current.userId !== report.authorId || (current.comment ?? '') !== report.comment)) {
                throw new Error('La ressenya ha canviat. Revisa la versió actual abans de retirar-la.');
            }
            if (current) transaction.delete(reviewRef);
            if (action === 'suspend') {
                transaction.set(doc(db, 'reviewSuspensions', report.authorId), { createdAt: serverTimestamp(), moderator: viewer() });
            }
        }
        transaction.delete(ref);
    });
}
