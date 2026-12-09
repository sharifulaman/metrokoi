import * as Crypto from 'expo-crypto';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { zustandStorage } from '@/lib/storage';
import type { Lang, ThemeMode } from '@/models';

/** Every kind of notification the rider can switch on or off (the master `notifications` switch comes first). */
export type NotifyType = 'nearStation' | 'rideProgress' | 'exit' | 'firstTrain' | 'lastTrain';
export const NOTIFY_TYPES: NotifyType[] = ['nearStation', 'rideProgress', 'exit', 'firstTrain', 'lastTrain'];

interface SettingsState {
  lang: Lang;
  themeMode: ThemeMode;
  onboarded: boolean;
  notifications: boolean;
  /** the rider read what the gate survey collects and agreed to help */
  surveyConsent: boolean;
  /** which kinds are on (all on by default) */
  notifyTypes: Record<NotifyType, boolean>;
  /** the one-time location permission prompt has been shown */
  locationAsked: boolean;
  deviceId: string;
  /** the rider agreed to share rides (anonymous); off until they turn it on */
  shareRides: boolean;
  /** ride detection with the app closed ("Always" location, station geofences); off unless turned on */
  autoRideBackground: boolean;
  favourites: string[];
  /** show the design's fixed sample data instead of the real timetable (off by default) */
  /** the journey screen's last From / To stations, restored on the next visit */
  /** 3D view: show the real map (OpenStreetMap buildings, streets and place names) */
  realMap3d: boolean;
  tripFrom: string | null;
  tripTo: string | null;
  setLang(l: Lang): void;
  setThemeMode(m: ThemeMode): void;
  setOnboarded(v: boolean): void;
  setNotifications(v: boolean): void;
  setSurveyConsent(v: boolean): void;
  setNotifyType(t: NotifyType, on: boolean): void;
  setLocationAsked(v: boolean): void;
  setShareRides(v: boolean): void;
  setAutoRideBackground(v: boolean): void;
  toggleFavourite(stationId: string): void;
  setRealMap3d(v: boolean): void;
  setTripFrom(id: string | null): void;
  setTripTo(id: string | null): void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      lang: 'bn',
      themeMode: 'system',
      onboarded: false,
      notifications: false,
      surveyConsent: false,
      notifyTypes: { nearStation: true, rideProgress: true, exit: true, firstTrain: false, lastTrain: false },
      locationAsked: false,
      deviceId: Crypto.randomUUID(),
      shareRides: false,
      autoRideBackground: false,
      favourites: [],
      realMap3d: true,
      // From follows the rider's nearest station once location is known; no made-up start before that
      tripFrom: null,
      tripTo: 'motijheel',
      setLang: (lang) => set({ lang }),
      setThemeMode: (themeMode) => set({ themeMode }),
      setOnboarded: (onboarded) => set({ onboarded }),
      setNotifications: (notifications) => set({ notifications }),
      setSurveyConsent: (surveyConsent) => set({ surveyConsent }),
      setNotifyType: (t, on) => set((st) => ({ notifyTypes: { ...st.notifyTypes, [t]: on } })),
      setLocationAsked: (locationAsked) => set({ locationAsked }),
      setShareRides: (shareRides) => set({ shareRides }),
      setAutoRideBackground: (autoRideBackground) => set({ autoRideBackground }),
      setRealMap3d: (realMap3d) => set({ realMap3d }),
      setTripFrom: (tripFrom) => set({ tripFrom }),
      setTripTo: (tripTo) => set({ tripTo }),
      toggleFavourite: (id) =>
        set((s) => ({ favourites: s.favourites.includes(id) ? s.favourites.filter((f) => f !== id) : [...s.favourites, id] })),
    }),
    {
      name: 'settings',
      version: 1,
      storage: createJSONStorage(() => zustandStorage('metro-koi')),
      // older saved settings are kept as they are (the removed "sample data" flag is ignored)
      migrate: (persisted) => persisted as SettingsState,
    },
  ),
);
