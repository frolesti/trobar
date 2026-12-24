import type { Timestamp } from 'firebase/firestore';

export interface LegalAcceptance {
    termsVersion: string;
    privacyVersion: string;
    termsRead: true;
    privacyRead: true;
    acceptedAt: Timestamp;
    platform: 'ios' | 'android' | 'web';
}

/** Preferències de notificacions push */
export interface NotificationPreferences {
    /** Recordatori abans del partit (minuts). 0 = desactivat */
    matchReminder: 0 | 30 | 60 | 120;
    /** Notificar resultats en directe */
    liveResults: boolean;
    /** Alertes de nous bars verificats a prop */
    newBarNearby: boolean;
    /** Promocions de bars premium */
    barPromotions: boolean;
}

/** Preferències de notificacions per a propietaris de bars */
export interface BarOwnerNotificationPreferences {
    /** Notificar noves ressenyes */
    newReviews: boolean;
    /** Notificar noves valoracions */
    newRatings: boolean;
    /** Recordatori de partits propers que emets */
    upcomingMatches: boolean;
    /** Notificar nous seguidors */
    newFollowers: boolean;
}

export const DEFAULT_BAR_OWNER_NOTIFICATION_PREFS: BarOwnerNotificationPreferences = {
    newReviews: true,
    newRatings: true,
    upcomingMatches: true,
    newFollowers: false,
};

/** Preferències de visualització de l'app */
export interface DisplayPreferences {
    /** Categoria per defecte al llistat de partits */
    defaultCategory: 'all' | 'masculino' | 'femenino';
    /** Radi de cerca de bars al mapa (metres) */
    searchRadius: 500 | 1000 | 2000 | 5000 | 10000;
}

/** Totes les preferències d'usuari agrupades */
export interface UserPreferences {
    notifications: NotificationPreferences;
    barOwnerNotifications?: BarOwnerNotificationPreferences;
    display: DisplayPreferences;
}

/** Valors per defecte de les preferències */
export const DEFAULT_PREFERENCES: UserPreferences = {
    notifications: {
        matchReminder: 60,
        liveResults: true,
        newBarNearby: false,
        barPromotions: false,
    },
    display: {
        defaultCategory: 'all',
        searchRadius: 2000,
    },
};

export interface UserProfile {
    id: string;
    name: string;
    surname?: string;
    email: string;
    avatar?: string;
    favoriteTeam?: string;
    favoriteSport?: string;
    role?: 'user' | 'bar_owner' | 'admin';
    canModerateBars?: boolean;
    canModerateReviews?: boolean;
    ownedBars?: string[]; // Array d'IDs de bars propietat d'aquest usuari
    preferences?: UserPreferences;
    legalAcceptance?: LegalAcceptance;
}
