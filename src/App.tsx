/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Patient, VisitRecord } from './types';
import { INITIAL_PATIENTS, INITIAL_VISITS, COMMON_FORMULAS } from './mockData';
import { Navbar } from './components/Navbar';
import { PatientSearch } from './components/PatientSearch';
import { ConsultationForm } from './components/ConsultationForm';
import { NewPatientModal } from './components/NewPatientModal';
import { PatientHistoryModal } from './components/PatientHistoryModal';
import { FormulaLibraryModal } from './components/FormulaLibraryModal';
import { DeploymentGuideModal } from './components/DeploymentGuideModal';
import { BackupRestoreModal } from './components/BackupRestoreModal';
import { MobileBottomNav } from './components/MobileBottomNav';

export default function App() {
  // Load initial data from localStorage or mockData
  const [patients, setPatients] = useState<Patient[]>(() => {
    const saved = localStorage.getItem('muyuan_patients_v1');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* ignore */ }
    }
    return INITIAL_PATIENTS;
  });

  const [visits, setVisits] = useState<VisitRecord[]>(() => {
    const saved = localStorage.getItem('muyuan_visits_v1');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* ignore */ }
    }
    return INITIAL_VISITS;
  });

  // Sync to localStorage
  useEffect(() => {
    localStorage.setItem('muyuan_patients_v1', JSON.stringify(patients));
  }, [patients]);

  useEffect(() => {
    localStorage.setItem('muyuan_visits_v1', JSON.stringify(visits));
  }, [visits]);

  // View state
  const [currentView, setCurrentView] = useState<'search' | 'consultation'>('search');
  const [selectedPatientIdForConsult, setSelectedPatientIdForConsult] = useState<string | undefined>(undefined);
  const [editingVisit, setEditingVisit] = useState<VisitRecord | null>(null);

  // Modals state
  const [historyPatient, setHistoryPatient] = useState<Patient | null>(null);
  const [isNewPatientOpen, setIsNewPatientOpen] = useState(false);
  const [newPatientDefaultName, setNewPatientDefaultName] = useState('');
  const [isFormulasOpen, setIsFormulasOpen] = useState(false);
  const [isDeploymentOpen, setIsDeploymentOpen] = useState(false);
  const [isBackupOpen, setIsBackupOpen] = useState(false);

  // Handlers
  const handleSaveNewPatient = (newPatient: Patient) => {
    setPatients([newPatient, ...patients]);
    setIsNewPatientOpen(false);
    setSelectedPatientIdForConsult(newPatient.id);
    setEditingVisit(null);
    setCurrentView('consultation');
  };

  const handleDeletePatient = (patientId: string) => {
    if (window.confirm('确认删除该患者档案及所有相关医案记录？')) {
      setPatients(patients.filter(p => p.id !== patientId));
      setVisits(visits.filter(v => v.patientId !== patientId));
    }
  };

  const handleSaveVisit = (visit: VisitRecord) => {
    if (editingVisit) {
      // Update existing visit
      setVisits(visits.map(v => v.id === visit.id ? visit : v));
    } else {
      // Add new visit
      setVisits([visit, ...visits]);
    }
    setEditingVisit(null);
    setCurrentView('search');
  };

  const handleStartNewConsultation = (prefillId?: string) => {
    setSelectedPatientIdForConsult(prefillId || patients[0]?.id);
    setEditingVisit(null);
    setCurrentView('consultation');
  };

  const handleRestoreData = (restoredPatients: Patient[], restoredVisits: VisitRecord[]) => {
    setPatients(restoredPatients);
    setVisits(restoredVisits);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans text-slate-900 w-full max-w-[100vw] overflow-x-hidden">
      <Navbar
        onOpenDeploymentGuide={() => setIsDeploymentOpen(true)}
        onOpenBackup={() => setIsBackupOpen(true)}
        onOpenFormulas={() => setIsFormulasOpen(true)}
        patientCount={patients.length}
        visitCount={visits.length}
      />

      <main className="flex-1 w-full max-w-full overflow-x-hidden">
        {currentView === 'search' ? (
          <PatientSearch
            patients={patients}
            visits={visits}
            onSelectPatient={(p) => {
              setHistoryPatient(p);
            }}
            onStartNewConsultation={(name) => {
              if (name) {
                const existing = patients.find(p => p.name === name);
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
            onViewPatientHistory={(p) => setHistoryPatient(p)}
            onEditPatient={(p) => {}}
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
              setPatients(prev => [newPatient, ...prev]);
              setSelectedPatientIdForConsult(newPatient.id);
            }}
            onSaveVisit={handleSaveVisit}
            onCancel={() => {
              setEditingVisit(null);
              setCurrentView('search');
            }}
            formulas={COMMON_FORMULAS}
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

      {historyPatient && (
        <PatientHistoryModal
          patient={historyPatient}
          visits={visits}
          onClose={() => setHistoryPatient(null)}
          onStartNewVisitForPatient={(pid) => {
            setHistoryPatient(null);
            handleStartNewConsultation(pid);
          }}
          onEditVisit={(visit) => {
            setHistoryPatient(null);
            setEditingVisit(visit);
            setSelectedPatientIdForConsult(visit.patientId);
            setCurrentView('consultation');
          }}
        />
      )}

      {isFormulasOpen && (
        <FormulaLibraryModal
          formulas={COMMON_FORMULAS}
          onClose={() => setIsFormulasOpen(false)}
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
          onClose={() => setIsBackupOpen(false)}
          onRestoreData={handleRestoreData}
        />
      )}

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        currentView={currentView}
        onNavigateHome={() => {
          setHistoryPatient(null);
          setIsNewPatientOpen(false);
          setIsFormulasOpen(false);
          setIsDeploymentOpen(false);
          setIsBackupOpen(false);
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
