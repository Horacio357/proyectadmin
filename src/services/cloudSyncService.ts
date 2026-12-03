import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { ref, uploadString, getDownloadURL } from 'firebase/storage';
import { db, isFirebaseConfigured, storage } from './firebaseClient';
import {
  ActivityLogEntry,
  Employee,
  FleetUnit,
  MechanicalIncident,
  MonthlyRoster,
  SuggestionRequest,
} from '../types';

export const cloudSyncService = {
  isEnabled(): boolean {
    return isFirebaseConfigured && db !== null;
  },

  subscribeEmployees(onData: (employees: Employee[]) => void): Unsubscribe {
    if (!db) return () => {};
    return onSnapshot(collection(db, 'employees'), (snap) => {
      if (snap.empty) return;
      const list = snap.docs.map((d) => d.data() as Employee);
      onData(list);
    });
  },

  async saveEmployee(employee: Employee): Promise<void> {
    if (!db) return;
    await setDoc(doc(db, 'employees', employee.id), employee, { merge: true });
  },

  subscribeRoster(
    year: number,
    month: number,
    onData: (roster: MonthlyRoster) => void
  ): Unsubscribe {
    if (!db) return () => {};
    const docId = `${year}_${month}`;
    return onSnapshot(doc(db, 'rosters', docId), (snap) => {
      if (!snap.exists()) return;
      onData(snap.data() as MonthlyRoster);
    });
  },

  async saveRoster(roster: MonthlyRoster): Promise<void> {
    if (!db) return;
    const docId = `${roster.anio}_${roster.mes}`;
    await setDoc(doc(db, 'rosters', docId), roster, { merge: true });
  },

  async confirmRosterRead(
    year: number,
    month: number,
    employeeId: string,
    isoTimestamp: string
  ): Promise<void> {
    if (!db) return;
    const docId = `${year}_${month}`;
    await updateDoc(doc(db, 'rosters', docId), {
      [`confirmacionesLectura.${employeeId}`]: isoTimestamp,
      updatedAt: isoTimestamp,
    });
  },

  subscribeFleetUnits(onData: (units: FleetUnit[]) => void): Unsubscribe {
    if (!db) return () => {};
    return onSnapshot(collection(db, 'fleetUnits'), (snap) => {
      if (snap.empty) return;
      onData(snap.docs.map((d) => d.data() as FleetUnit));
    });
  },

  async saveFleetUnit(unit: FleetUnit): Promise<void> {
    if (!db) return;
    await setDoc(doc(db, 'fleetUnits', unit.id), unit, { merge: true });
  },

  subscribeIncidents(onData: (incidents: MechanicalIncident[]) => void): Unsubscribe {
    if (!db) return () => {};
    return onSnapshot(collection(db, 'incidents'), (snap) => {
      if (snap.empty) return;
      onData(snap.docs.map((d) => d.data() as MechanicalIncident));
    });
  },

  async saveIncident(incident: MechanicalIncident): Promise<void> {
    if (!db) return;
    await setDoc(doc(db, 'incidents', incident.id), incident, { merge: true });
  },

  subscribeSuggestions(onData: (suggestions: SuggestionRequest[]) => void): Unsubscribe {
    if (!db) return () => {};
    return onSnapshot(collection(db, 'suggestions'), (snap) => {
      if (snap.empty) return;
      onData(snap.docs.map((d) => d.data() as SuggestionRequest));
    });
  },

  async saveSuggestion(req: SuggestionRequest): Promise<void> {
    if (!db) return;
    await setDoc(doc(db, 'suggestions', req.id), req, { merge: true });
  },

  async saveActivityLogEntry(entry: ActivityLogEntry): Promise<void> {
    if (!db) return;
    await setDoc(doc(db, 'activityLog', entry.id), entry);
  },

  /**
   * Sube la foto de perfil a Firebase Storage si está configurado; de lo contrario conserva el DataURL comprimido.
   */
  async uploadAvatar(employeeId: string, dataUrl: string): Promise<string> {
    if (!storage || !isFirebaseConfigured) {
      return dataUrl;
    }
    const avatarRef = ref(storage, `avatars/${employeeId}.jpg`);
    await uploadString(avatarRef, dataUrl, 'data_url');
    return getDownloadURL(avatarRef);
  },
};
