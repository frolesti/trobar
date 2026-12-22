import { collection, doc, documentId, getDoc, getDocs, limit, orderBy, query, QueryDocumentSnapshot, startAfter, Timestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../config/firebase';

export type ModerationBar = { id: string; name: string; address: string; hidden: boolean };
export type ModerationReport = { id: string; subject: string; message: string; date: string; barId?: string };
export type ModerationEvent = { id: string; hidden: boolean; reason: string; date: string };
export type ModerationCursor = QueryDocumentSnapshot;
export type ModerationPage<T> = { items: T[]; cursor: ModerationCursor | null };
const PAGE_SIZE = 30;

function requiredText(value: unknown): string {
    if (typeof value !== 'string' || !value.trim()) throw new Error('El registre conté dades incompletes. Torna a carregar la llista.');
    return value;
}
function dateText(value: unknown): string {
    if (!(value instanceof Timestamp)) throw new Error('El registre no té una data vàlida.');
    return value.toDate().toLocaleString('ca-ES');
}
function toBar(snapshot: QueryDocumentSnapshot): ModerationBar {
    const data = snapshot.data();
    return { id: snapshot.id, name: requiredText(data.name), address: typeof data.address === 'string' ? data.address : '', hidden: data.moderationHidden === true };
}
export function reportBarId(message: string): string | undefined {
    const id = /^Local: [^\n]+\nIdentificador: ([^\n]+)\nMotiu: /.exec(message)?.[1];
    return id && id.length <= 255 && !id.includes('/') ? id : undefined;
}
export async function listModerationBars(cursor?: ModerationCursor | null): Promise<ModerationPage<ModerationBar>> {
    const snapshot = await getDocs(query(collection(db, 'bars'), orderBy(documentId()), ...(cursor ? [startAfter(cursor)] : []), limit(PAGE_SIZE)));
    return { items: snapshot.docs.map(toBar), cursor: snapshot.size === PAGE_SIZE ? snapshot.docs[snapshot.size - 1] : null };
}
export async function getModerationBar(id: string): Promise<ModerationBar> {
    const snapshot = await getDoc(doc(db, 'bars', id));
    if (!snapshot.exists()) throw new Error('Aquest local ja no existeix.');
    return toBar(snapshot);
}
export async function listModerationReports(cursor?: ModerationCursor | null): Promise<ModerationPage<ModerationReport>> {
    const snapshot = await getDocs(query(collection(db, 'contactMessages'), orderBy('createdAt', 'desc'), ...(cursor ? [startAfter(cursor)] : []), limit(PAGE_SIZE)));
    const items = snapshot.docs.map(record => {
        const data = record.data();
        const message = typeof data.barId === 'string' && typeof data.message === 'string' ? data.message : requiredText(data.message);
        const barId = typeof data.barId === 'string' ? data.barId : reportBarId(message);
        return { id: record.id, subject: requiredText(data.subject), message, date: dateText(data.createdAt), ...(barId ? { barId } : {}) };
    });
    return { items, cursor: snapshot.size === PAGE_SIZE ? snapshot.docs[snapshot.size - 1] : null };
}
export async function listModerationHistory(barId: string): Promise<ModerationEvent[]> {
    const snapshot = await getDocs(query(collection(db, 'barModeration', barId, 'events'), orderBy('createdAt', 'desc'), limit(20)));
    return snapshot.docs.map(record => {
        const data = record.data();
        return { id: record.id, hidden: data.hidden === true, reason: requiredText(data.reason), date: dateText(data.createdAt) };
    });
}
export async function setBarHidden(bar: ModerationBar, reason: string): Promise<boolean> {
    const response = await httpsCallable<{ barId: string; hidden: boolean; expectedHidden: boolean; reason: string }, { hidden: boolean }>(functions, 'moderateBar')({
        barId: bar.id, hidden: !bar.hidden, expectedHidden: bar.hidden, reason,
    });
    if (response.data?.hidden !== !bar.hidden) throw new Error('No s’ha pogut confirmar el canvi. Actualitza la llista.');
    return response.data.hidden;
}
