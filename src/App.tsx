/**
 * @license
 * SPDX-License-Identifier: LicenseRef-NonCommercial
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  CloudSyncConfig,
  FormulaTemplate,
  Patient,
  SyncStatusState,
  TombstoneRecord,
  VisitRecord,
} from './types';
import { INITIAL_PATIENTS, INITIAL_VISITS, COMMON_FORMULAS } from './mockData';
import { Navbar } from './components/Navbar';
import { PatientSearch } from './components/PatientSearch';
import { ConsultationForm } from './components/ConsultationForm';
import { NewPatientModal } from './components/NewPatientModal';
import { PatientHistoryModal } from './components/PatientHistoryModal';
import { FormulaLibraryModal } from './components/FormulaLibraryModal';
import { DeploymentGuideModal } from './components/DeploymentGuideModal';
import { BackupRestoreModal } from './components/BackupRestoreModal';
import { CloudSyncModal } from './components/CloudSyncModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { AIAssistantModal } from './components/AIAssistantModal';
import { ImportProgressBanner } from './components/ImportProgressBanner';
import {
  createLocalSnapshot,
  getDefaultSyncConfig,
  loadCloudSyncConfig,
  loadInitialDatabase,
  saveDatabaseState,
} from './utils/storageEngine';
import { executeCloudSync } from './utils/cloudSync';
import { normalizeVisitRecord } from './utils/exportImport';
import { normalizeFormulaTemplate } from './utils/formulaImport';

const readInitialFallbackPatients = (): Patient[] => {
  try {
    const saved = localStorage.getItem('muyuan_patients_v1');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return INITIAL_PATIENTS;
};

const readInitialFallbackVisits = (): VisitRecord[] => {
  try {
    const saved = localStorage.getItem('muyuan_visits_v1');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return INITIAL_VISITS;
};

const readInitialFallbackCustomFormulas = (): FormulaTemplate[] => {
  try {
    const saved = localStorage.getItem('muyuan_custom_formulas_v1');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.map((f, idx) => normalizeFormulaTemplate(f, idx));
      }
    }
  } catch {
    // ignore
  }
  return [];
};

export default function App() {
  const [patients, setPatients] = useState<Patient[]>(readInitialFallbackPatients);
  const [visits, setVisits] = useState<VisitRecord[]>(readInitialFallbackVisits);
  const [customFormulas, setCustomFormulas] = useState<FormulaTemplate[]>(
    readInitialFallbackCustomFormulas
  );
  const [tombstones, setTombstones] = useState<TombstoneRecord[]>([]);
  const [isDbHydrated, setIsDbHydrated] = useState(false);
  const [migrationBanner, setMigrationBanner] = useState<{
    active: boolean;
    pct: number;
    msg: string;
  }>({ active: false, pct: 0, msg: '' });

  const allFormulas = useMemo(
    () => [...customFormulas, ...COMMON_FORMULAS],
    [customFormulas]
  );

  const [syncConfig, setSyncConfig] = useState<CloudSyncConfig>(getDefaultSyncConfig);
  const [syncStatus, setSyncStatus] = useState<SyncStatusState>({ state: 'idle' });
  const isApplyingRemoteRef = useRef(false);
  const autoSaveTimerRef = useRef<number | null>(null);
  const launchSyncedRef = useRef(false);

  // Prevent accidentally closing tab while IndexedDB -> SQLite image migration is running
  useEffect(() => {
    if (!migrationBanner.active) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '正在将医案与图片升级迁移至 SQLite 存储引擎，请勿关闭页面！';
      return e.returnValue;
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [migrationBanner.active]);

  // Hydrate full dataset & sync configuration from active storage adapter (SQLite+OPFS / Native / IndexedDB fallback)
  useEffect(() => {
    let active = true;
    (async () => {
      const dbData = await loadInitialDatabase({
        onMigrationProgress: (pct, msg) => {
          if (!active) return;
          setMigrationBanner({
            active: pct < 100,
            pct,
            msg,
          });
        },
      });
      const loadedSyncConfig = await loadCloudSyncConfig();
      if (!active) return;

      isApplyingRemoteRef.current = true;
      setPatients(dbData.patients);
      setVisits(dbData.visits);
      setCustomFormulas(dbData.customFormulas || []);
      setTombstones(dbData.tombstones);
      setSyncConfig(loadedSyncConfig);
      if (loadedSyncConfig.lastSyncAt) {
        setSyncStatus({ state: 'idle', lastSyncAt: loadedSyncConfig.lastSyncAt });
      }
      setMigrationBanner((prev) => (prev.active ? { active: false, pct: 100, msg: '' } : prev));
      setIsDbHydrated(true);
      window.setTimeout(() => {
        isApplyingRemoteRef.current = false;
      }, 100);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist every dataset mutation safely once hydrated
  useEffect(() => {
    if (!isDbHydrated) return;
    saveDatabaseState(patients, visits, tombstones, customFormulas);
  }, [patients, visits, tombstones, customFormulas, isDbHydrated]);

  const runSilentBidirectionalSync = useCallback(
    async (
      cfg: CloudSyncConfig,
      pList: Patient[],
      vList: VisitRecord[],
      fList: FormulaTemplate[],
      tList: TombstoneRecord[]
    ) => {
      setSyncStatus((prev) => ({ ...prev, state: 'syncing' }));
      const res = await executeCloudSync({
        config: cfg,
        mode: 'bidirectional',
        patients: pList,
        visits: vList,
        customFormulas: fList,
        tombstones: tList,
      });

      if (res.success) {
        if (res.changedLocal) {
          isApplyingRemoteRef.current = true;
          setPatients(res.patients);
          setVisits(res.visits);
          setCustomFormulas(res.customFormulas || []);
          setTombstones(res.tombstones);
          window.setTimeout(() => {
            isApplyingRemoteRef.current = false;
          }, 150);
        }
        setSyncConfig(res.updatedConfig);
        setSyncStatus({
          state: 'success',
          lastSyncAt: res.updatedConfig.lastSyncAt,
          message: res.message,
        });
      } else {
        setSyncStatus((prev) => ({
          ...prev,
          state: 'error',
          message: res.message,
        }));
      }
    },
    []
  );

  // Auto-sync on launch when enabled
  useEffect(() => {
    if (!isDbHydrated || launchSyncedRef.current) return;
    launchSyncedRef.current = true;
    if (syncConfig.enabled && syncConfig.autoSyncOnLaunch) {
      runSilentBidirectionalSync(syncConfig, patients, visits, customFormulas, tombstones);
    }
  }, [isDbHydrated, syncConfig, patients, visits, customFormulas, tombstones, runSilentBidirectionalSync]);

  // Debounced auto-sync on local edits when enabled
  useEffect(() => {
    if (!isDbHydrated || isApplyingRemoteRef.current) return;
    if (!syncConfig.enabled || !syncConfig.autoSyncOnSave) return;

    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      runSilentBidirectionalSync(syncConfig, patients, visits, customFormulas, tombstones);
    }, 2500);

    return () => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [patients, visits, customFormulas, tombstones, isDbHydrated, syncConfig, runSilentBidirectionalSync]);

  // View state
  const [currentView, setCurrentView] = useState<'search' | 'consultation'>('search');
  const [selectedPatientIdForConsult, setSelectedPatientIdForConsult] = useState<string | undefined>(undefined);
  const [editingVisit, setEditingVisit] = useState<VisitRecord | null>(null);

  // Modals state
  const [historyPatientId, setHistoryPatientId] = useState<string | null>(null);
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);
  const [isNewPatientOpen, setIsNewPatientOpen] = useState(false);
  const [newPatientDefaultName, setNewPatientDefaultName] = useState('');
  const [isFormulasOpen, setIsFormulasOpen] = useState(false);
  const [isDeploymentOpen, setIsDeploymentOpen] = useState(false);
  const [isBackupOpen, setIsBackupOpen] = useState(false);
  const [isCloudSyncOpen, setIsCloudSyncOpen] = useState(false);
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState(false);

  const historyPatient = patients.find((p) => p.id === historyPatientId) || null;
  const activeConsultPatient = patients.find((p) => p.id === selectedPatientIdForConsult);

  // Handlers
  const handleSaveNewPatient = (newPatient: Patient) => {
    const now = Date.now();
    const stamped: Patient = {
      ...newPatient,
      createdAt: newPatient.createdAt ?? now,
      updatedAt: now,
    };
    setPatients((prev) => [stamped, ...prev]);
    setIsNewPatientOpen(false);
    setSelectedPatientIdForConsult(stamped.id);
    setEditingVisit(null);
    setCurrentView('consultation');
  };

  const handleUpdatePatient = (updatedPatient: Patient) => {
    const now = Date.now();
    const prevPatient = patients.find((p) => p.id === updatedPatient.id);
    const stamped: Patient = {
      ...updatedPatient,
      createdAt: updatedPatient.createdAt ?? prevPatient?.createdAt ?? now,
      updatedAt: now,
    };
    setPatients((prev) => prev.map((p) => (p.id === stamped.id ? stamped : p)));
    if (prevPatient && prevPatient.name !== stamped.name) {
      setVisits((prev) =>
        prev.map((v) =>
          v.patientId === stamped.id
            ? { ...v, patientName: stamped.name, updatedAt: now }
            : v
        )
      );
    }
    setEditingPatient(null);
  };

  const handleDeletePatient = (patientId: string) => {
    const now = Date.now();
    const victimVisits = visits.filter((v) => v.patientId === patientId);
    const newTombstones: TombstoneRecord[] = [
      {
        id: `patient:${patientId}`,
        entityId: patientId,
        entityType: 'patient',
        deletedAt: now,
      },
      ...victimVisits.map((v) => ({
        id: `visit:${v.id}`,
        entityId: v.id,
        entityType: 'visit' as const,
        deletedAt: now,
      })),
    ];

    setPatients((prev) => prev.filter((p) => p.id !== patientId));
    setVisits((prev) => prev.filter((v) => v.patientId !== patientId));
    setTombstones((prev) => {
      const map = new Map(prev.map((t) => [t.id, t]));
      for (const nt of newTombstones) {
        map.set(nt.id, nt);
      }
      return Array.from(map.values());
    });

    if (historyPatientId === patientId) {
      setHistoryPatientId(null);
    }
    if (editingPatient?.id === patientId) {
      setEditingPatient(null);
    }
    if (editingVisit?.patientId === patientId) {
      setEditingVisit(null);
    }
    if (selectedPatientIdForConsult === patientId) {
      setSelectedPatientIdForConsult(undefined);
    }
  };

  const handleDeleteVisit = (visitId: string) => {
    const now = Date.now();
    const tombstone: TombstoneRecord = {
      id: `visit:${visitId}`,
      entityId: visitId,
      entityType: 'visit',
      deletedAt: now,
    };

    setVisits((prev) => prev.filter((v) => v.id !== visitId));
    setTombstones((prev) => {
      const map = new Map(prev.map((t) => [t.id, t]));
      map.set(tombstone.id, tombstone);
      return Array.from(map.values());
    });
    if (editingVisit?.id === visitId) {
      setEditingVisit(null);
    }
  };

  const handleSaveVisit = (visit: VisitRecord) => {
    const now = Date.now();
    const stamped: VisitRecord = {
      ...visit,
      createdAt: visit.createdAt ?? now,
      updatedAt: now,
    };
    if (editingVisit) {
      setVisits((prev) => prev.map((v) => (v.id === stamped.id ? stamped : v)));
    } else {
      setVisits((prev) => [stamped, ...prev]);
    }
    setEditingVisit(null);
    setCurrentView('search');
  };

  const handleStartNewConsultation = (prefillId?: string) => {
    setSelectedPatientIdForConsult(prefillId || patients[0]?.id);
    setEditingVisit(null);
    setCurrentView('consultation');
  };

  const handleAddCustomFormulas = (incoming: FormulaTemplate[]) => {
    if (!incoming || incoming.length === 0) return;
    const now = Date.now();
    const stamped = incoming.map((f, idx) =>
      normalizeFormulaTemplate(
        {
          ...f,
          isCustom: true,
          createdAt: f.createdAt ?? now,
          updatedAt: now,
        },
        idx
      )
    );
    setCustomFormulas((prev) => {
      const map = new Map<string, FormulaTemplate>();
      stamped.forEach((f) => map.set(f.id, f));
      prev.forEach((f) => {
        if (!map.has(f.id)) map.set(f.id, f);
      });
      return Array.from(map.values());
    });
  };

  const handleDeleteCustomFormula = (formulaId: string) => {
    const now = Date.now();
    const tombstone: TombstoneRecord = {
      id: `formula:${formulaId}`,
      entityId: formulaId,
      entityType: 'formula',
      deletedAt: now,
    };
    setCustomFormulas((prev) => prev.filter((f) => f.id !== formulaId));
    setTombstones((prev) => {
      const map = new Map(prev.map((t) => [t.id, t]));
      map.set(tombstone.id, tombstone);
      return Array.from(map.values());
    });
  };

  const handleRestoreData = (
    restoredPatients: Patient[],
    restoredVisits: VisitRecord[],
    restoredFormulas?: FormulaTemplate[]
  ) => {
    const now = Date.now();
    createLocalSnapshot('多格式导入恢复前自动快照', patients, visits, tombstones, customFormulas);
    setPatients(
      restoredPatients.map((p) => ({
        ...p,
        createdAt: p.createdAt ?? now,
        updatedAt: now,
      }))
    );
    setVisits(
      restoredVisits.map((v) =>
        normalizeVisitRecord({
          ...v,
          createdAt: v.createdAt ?? now,
          updatedAt: now,
        })
      )
    );
    if (Array.isArray(restoredFormulas)) {
      setCustomFormulas(
        restoredFormulas.map((f, idx) =>
          normalizeFormulaTemplate(
            {
              ...f,
              isCustom: true,
              createdAt: f.createdAt ?? now,
              updatedAt: now,
            },
            idx
          )
        )
      );
    }
  };

  const handleApplySyncedDataset = (
    nextPatients: Patient[],
    nextVisits: VisitRecord[],
    nextTombstones: TombstoneRecord[],
    nextCustomFormulas?: FormulaTemplate[]
  ) => {
    isApplyingRemoteRef.current = true;
    setPatients(nextPatients);
    setVisits(nextVisits.map(normalizeVisitRecord));
    setTombstones(nextTombstones);
    if (Array.isArray(nextCustomFormulas)) {
      setCustomFormulas(
        nextCustomFormulas.map((f, idx) => normalizeFormulaTemplate(f, idx))
      );
    }
    window.setTimeout(() => {
      isApplyingRemoteRef.current = false;
    }, 150);
  };

  return (
    <div className="min-h-[100dvh] bg-slate-100 flex flex-col font-sans text-slate-900 w-full max-w-[100vw] overflow-x-hidden">
      <Navbar
        onOpenDeploymentGuide={() => setIsDeploymentOpen(true)}
        onOpenBackup={() => setIsBackupOpen(true)}
        onOpenCloudSync={() => setIsCloudSyncOpen(true)}
        onOpenFormulas={() => setIsFormulasOpen(true)}
        onOpenAiAssistant={() => setIsAiAssistantOpen(true)}
        patientCount={patients.length}
        visitCount={visits.length}
        syncStatus={syncStatus}
      />

      <main className="flex-1 w-full max-w-full overflow-x-hidden">
        {migrationBanner.active && (
          <div className="max-w-4xl mx-auto px-3 sm:px-6 pt-3">
            <ImportProgressBanner
              status={{
                phase: 'importing',
                progress: migrationBanner.pct,
                title: '正在将旧版 IndexedDB 医案与图片无损升级至 SQLite 存储引擎（请勿关闭页面）',
                detail: migrationBanner.msg,
              }}
              showSteps={false}
            />
          </div>
        )}
        {currentView === 'search' ? (
          <PatientSearch
            patients={patients}
            visits={visits}
            onSelectPatient={(p) => {
              setHistoryPatientId(p.id);
            }}
            onStartNewConsultation={(name) => {
              if (name) {
                const existing = patients.find((p) => p.name === name);
                if (existing) {
                  handleStartNewConsultation(existing.id);
                } else {
                  setNewPatientDefaultName(name);
                  setIsNewPatientOpen(true);
                }
              } else {
                handleStartNewConsultation();
              }
            }}
            onViewPatientHistory={(p) => setHistoryPatientId(p.id)}
            onEditPatient={(p) => setEditingPatient(p)}
            onDeletePatient={handleDeletePatient}
            onAddNewPatientModal={(defaultName) => {
              setNewPatientDefaultName(defaultName || '');
              setIsNewPatientOpen(true);
            }}
          />
        ) : (
          <ConsultationForm
            patients={patients}
            selectedPatientId={selectedPatientIdForConsult}
            editingVisit={editingVisit}
            onAddPatient={(newPatient) => {
              const now = Date.now();
              const stamped: Patient = {
                ...newPatient,
                createdAt: newPatient.createdAt ?? now,
                updatedAt: now,
              };
              setPatients((prev) => [stamped, ...prev]);
              setSelectedPatientIdForConsult(stamped.id);
            }}
            onSaveVisit={handleSaveVisit}
            onCancel={() => {
              setEditingVisit(null);
              setCurrentView('search');
            }}
            formulas={allFormulas}
            onAddCustomFormulas={handleAddCustomFormulas}
            onDeleteCustomFormula={handleDeleteCustomFormula}
          />
        )}
      </main>

      {/* Modals */}
      {isNewPatientOpen && (
        <NewPatientModal
          initialName={newPatientDefaultName}
          onClose={() => setIsNewPatientOpen(false)}
          onSavePatient={handleSaveNewPatient}
        />
      )}

      {editingPatient && (
        <NewPatientModal
          editingPatient={editingPatient}
          onClose={() => setEditingPatient(null)}
          onSavePatient={handleUpdatePatient}
        />
      )}

      {historyPatient && (
        <PatientHistoryModal
          patient={historyPatient}
          visits={visits}
          customFormulas={customFormulas}
          onClose={() => setHistoryPatientId(null)}
          onStartNewVisitForPatient={(pid) => {
            setHistoryPatientId(null);
            handleStartNewConsultation(pid);
          }}
          onEditVisit={(visit) => {
            setHistoryPatientId(null);
            setEditingVisit(visit);
            setSelectedPatientIdForConsult(visit.patientId);
            setCurrentView('consultation');
          }}
          onEditPatient={(p) => setEditingPatient(p)}
          onDeletePatient={handleDeletePatient}
          onDeleteVisit={handleDeleteVisit}
        />
      )}

      {isFormulasOpen && (
        <FormulaLibraryModal
          formulas={allFormulas}
          onClose={() => setIsFormulasOpen(false)}
          onAddCustomFormulas={handleAddCustomFormulas}
          onDeleteCustomFormula={handleDeleteCustomFormula}
        />
      )}

      {isDeploymentOpen && (
        <DeploymentGuideModal
          onClose={() => setIsDeploymentOpen(false)}
        />
      )}

      {isBackupOpen && (
        <BackupRestoreModal
          patients={patients}
          visits={visits}
          customFormulas={customFormulas}
          onClose={() => setIsBackupOpen(false)}
          onRestoreData={handleRestoreData}
          onOpenCloudSync={() => setIsCloudSyncOpen(true)}
        />
      )}

      {isCloudSyncOpen && (
        <CloudSyncModal
          patients={patients}
          visits={visits}
          customFormulas={customFormulas}
          tombstones={tombstones}
          syncConfig={syncConfig}
          onUpdateSyncConfig={setSyncConfig}
          onApplySyncedDataset={handleApplySyncedDataset}
          onClose={() => setIsCloudSyncOpen(false)}
        />
      )}

      {isAiAssistantOpen && (
        <AIAssistantModal
          isOpen={isAiAssistantOpen}
          onClose={() => setIsAiAssistantOpen(false)}
          patient={activeConsultPatient}
          currentVisit={editingVisit || undefined}
        />
      )}

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        currentView={currentView}
        onNavigateHome={() => {
          setHistoryPatientId(null);
          setEditingPatient(null);
          setIsNewPatientOpen(false);
          setIsFormulasOpen(false);
          setIsDeploymentOpen(false);
          setIsBackupOpen(false);
          setIsCloudSyncOpen(false);
          setEditingVisit(null);
          setCurrentView('search');
          setTimeout(() => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            const searchInput = document.getElementById('patient-search-input') as HTMLInputElement | null;
            if (searchInput) {
              searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
              searchInput.focus();
            }
          }, 60);
        }}
        onNavigateConsultation={() => handleStartNewConsultation()}
        onOpenNewPatient={() => {
          setNewPatientDefaultName('');
          setIsNewPatientOpen(true);
        }}
        onOpenFormulas={() => setIsFormulasOpen(true)}
        onOpenBackup={() => setIsBackupOpen(true)}
      />
    </div>
  );
}

