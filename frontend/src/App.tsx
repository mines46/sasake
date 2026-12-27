import { useState, useEffect, useMemo, useCallback } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { LoginPage } from './components/LoginPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { DashboardPage } from './pages/DashboardPage';
import { BillingPage } from './pages/BillingPage';
import { StudentsPage } from './pages/StudentsPage';
import { ClassesPage } from './pages/ClassesPage';
import { SchedulePage } from './pages/SchedulePage';
import { 
  Settings, 
  ArrowLeft 
} from 'lucide-react';
import { 
  mockEnrollments, 
  mockAttendanceHistory, 
  mockClassSchedules 
} from './data/mockData';
import type { 
  EnrichedInvoice, 
  Student, 
  ClassItem, 
  ClassSchedule,
  User,
  Enrollment
} from './types';
import { studentApi } from './api/students';
import { classApi } from './api/classes';
import { invoiceApi } from './api/invoices';
import { enrollmentApi } from './api/enrollments';

const getInitialUser = (): User | null => {
  try {
    const raw = localStorage.getItem('sasake_auth_user');
    if (raw) {
      return JSON.parse(raw) as User;
    }
  } catch {
    // ignore parse error
  }
  return null;
};

function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(getInitialUser);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  
  // App-level live data states (clean empty initial arrays for production)
  const [invoices, setInvoices] = useState<EnrichedInvoice[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>(mockEnrollments);
  const [schedules, setSchedules] = useState<ClassSchedule[]>(mockClassSchedules);

  const [dbStatus, setDbStatus] = useState<'connected' | 'disconnected'>('connected');
  const [isSyncing, setIsSyncing] = useState(false);

  // Fetch live academy data on login and upon reconnect
  const loadLiveData = useCallback(async () => {
    if (!currentUser || currentUser.role === 'admin') {
      return;
    }
    setIsSyncing(true);
    try {
      const [studentsRes, classesRes, invoicesRes, enrollmentsRes, schedulesRes] = await Promise.allSettled([
        studentApi.getAll(),
        classApi.getAll(),
        invoiceApi.getAll(),
        enrollmentApi.getAll(),
        classApi.getAllSchedules(),
      ]);

      if (studentsRes.status === 'fulfilled') {
        setStudents(studentsRes.value);
      }
      if (classesRes.status === 'fulfilled') {
        setClasses(classesRes.value);
      }
      if (invoicesRes.status === 'fulfilled') {
        setInvoices(invoicesRes.value);
      }
      if (enrollmentsRes.status === 'fulfilled') {
        setEnrollments(enrollmentsRes.value);
      }
      if (schedulesRes.status === 'fulfilled') {
        setSchedules(schedulesRes.value);
      }

      if (
        studentsRes.status === 'fulfilled' ||
        classesRes.status === 'fulfilled' ||
        invoicesRes.status === 'fulfilled' ||
        enrollmentsRes.status === 'fulfilled' ||
        schedulesRes.status === 'fulfilled'
      ) {
        setDbStatus('connected');
      }
    } catch (err) {
      console.error('Failed to load live data:', err);
    } finally {
      setIsSyncing(false);
    }
  }, [currentUser]);

  useEffect(() => {
    let isMounted = true;
    const fetchInitialData = async () => {
      try {
        const [studentsRes, classesRes, invoicesRes, enrollmentsRes, schedulesRes] = await Promise.allSettled([
          studentApi.getAll(),
          classApi.getAll(),
          invoiceApi.getAll(),
          enrollmentApi.getAll(),
          classApi.getAllSchedules(),
        ]);
        if (!isMounted) return;
        if (studentsRes.status === 'fulfilled') setStudents(studentsRes.value);
        if (classesRes.status === 'fulfilled') setClasses(classesRes.value);
        if (invoicesRes.status === 'fulfilled') setInvoices(invoicesRes.value);
        if (enrollmentsRes.status === 'fulfilled') setEnrollments(enrollmentsRes.value);
        if (schedulesRes.status === 'fulfilled') setSchedules(schedulesRes.value);
        if (
          studentsRes.status === 'fulfilled' ||
          classesRes.status === 'fulfilled' ||
          invoicesRes.status === 'fulfilled' ||
          enrollmentsRes.status === 'fulfilled' ||
          schedulesRes.status === 'fulfilled'
        ) {
          setDbStatus('connected');
        }
      } catch (err) {
        console.error('Failed to load live data:', err);
      }
    };

    if (currentUser && currentUser.role !== 'admin') {
      fetchInitialData();
    }
    return () => {
      isMounted = false;
    };
  }, [currentUser]);

  // Periodic health check and auto-refresh when DB recovers
  useEffect(() => {
    if (!currentUser) return;

    let active = true;
    const checkHealth = async () => {
      try {
        const res = await fetch('/api/health');
        if (!res.ok) {
          if (active) setDbStatus('disconnected');
          return;
        }
        const data = await res.json();
        if (active) {
          const newStatus = data.database === 'connected' ? 'connected' : 'disconnected';
          setDbStatus((prev) => {
            if (prev === 'disconnected' && newStatus === 'connected') {
              loadLiveData();
            }
            return newStatus;
          });
        }
      } catch {
        if (active) setDbStatus('disconnected');
      }
    };

    const intervalTime = dbStatus === 'disconnected' ? 4000 : 15000;
    const timer = setInterval(checkHealth, intervalTime);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [currentUser, dbStatus, loadLiveData]);

  // Quick action modal triggers
  const [isNewStudentOpen, setIsNewStudentOpen] = useState(false);
  const [isNewInvoiceOpen, setIsNewInvoiceOpen] = useState(false);

  // Compute pending & overdue invoices count for sidebar notification badge
  const dueInvoiceCount = useMemo(() => {
    return invoices.filter((i) => i.status === 'pending' || i.status === 'overdue').length;
  }, [invoices]);

  // Auth handlers
  const handleLoginSuccess = (user: User, token: string) => {
    localStorage.setItem('sasake_auth_user', JSON.stringify(user));
    localStorage.setItem('sasake_auth_token', token);
    setCurrentUser(user);
  };

  const handleLogout = () => {
    localStorage.removeItem('sasake_auth_user');
    localStorage.removeItem('sasake_auth_token');
    setCurrentUser(null);
  };

  const handleUpdateCurrentUser = (updated: User) => {
    setCurrentUser(updated);
    try {
      localStorage.setItem('sasake_auth_user', JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  // Handlers for state modifications
  const handleAddInvoice = (newInvoice: EnrichedInvoice) => {
    setInvoices((prev) => [newInvoice, ...prev]);
  };

  const handleAddInvoices = (newInvoices: EnrichedInvoice[]) => {
    setInvoices((prev) => [...newInvoices, ...prev]);
  };

  const handleMarkInvoicePaid = (id: string) => {
    invoiceApi.updateStatus(id, 'paid').catch(() => {
      // Offline fallback
    });

    setInvoices((prev) =>
      prev.map((inv) => {
        if (inv.id === id) {
          return {
            ...inv,
            status: 'paid',
            paid_at: new Date().toISOString(),
          };
        }
        return inv;
      })
    );
  };

  const handleEnrollStudent = async (studentId: string, classId: string) => {
    try {
      const enr = await enrollmentApi.enroll(studentId, classId);
      setEnrollments((prev) => [
        ...prev.filter((e) => !(e.student_id === studentId && e.class_id === classId)),
        enr,
      ]);
    } catch (err) {
      console.error('Failed to enroll student via API:', err);
      const fallbackEnr: Enrollment = {
        id: `enr-${Date.now()}`,
        student_id: studentId,
        class_id: classId,
        enrolled_at: new Date().toISOString(),
        status: 'active',
      };
      setEnrollments((prev) => [
        ...prev.filter((e) => !(e.student_id === studentId && e.class_id === classId)),
        fallbackEnr,
      ]);
    }
  };

  const handleUnenrollStudent = async (studentId: string, classId: string) => {
    try {
      await enrollmentApi.unenroll(studentId, classId);
    } catch (err) {
      console.error('Failed to unenroll student via API:', err);
    }
    setEnrollments((prev) =>
      prev.filter((e) => !(e.student_id === studentId && e.class_id === classId))
    );
  };

  const handleSetStudentClasses = async (studentId: string, classIds: string[]) => {
    try {
      const updated = await enrollmentApi.setStudentClasses(studentId, classIds);
      setEnrollments((prev) => [
        ...prev.filter((e) => e.student_id !== studentId),
        ...updated,
      ]);
    } catch (err) {
      console.error('Failed to sync student classes via API:', err);
      const newEnrs: Enrollment[] = classIds.map((cid) => ({
        id: `enr-${studentId}-${cid}`,
        student_id: studentId,
        class_id: cid,
        enrolled_at: new Date().toISOString(),
        status: 'active',
      }));
      setEnrollments((prev) => [
        ...prev.filter((e) => e.student_id !== studentId),
        ...newEnrs,
      ]);
    }
  };

  const handleAddStudent = async (newStudent: Student, classIds?: string[]) => {
    try {
      const created = await studentApi.create({
        first_name: newStudent.first_name,
        last_name: newStudent.last_name,
        email: newStudent.email,
        phone: newStudent.phone,
        is_minor: newStudent.is_minor,
        guardian_name: newStudent.guardian_name,
        guardian_phone: newStudent.guardian_phone,
        course: newStudent.course,
        academic_year: newStudent.academic_year,
        school_name: newStudent.school_name,
        course_year: newStudent.course_year,
        status: newStudent.status,
      });
      setStudents((prev) => [created, ...prev.filter((s) => s.id !== created.id)]);
      if (classIds && classIds.length > 0) {
        await handleSetStudentClasses(created.id, classIds);
      }
    } catch (err) {
      console.error('Failed to create student via API:', err);
      setStudents((prev) => [newStudent, ...prev]);
      if (classIds && classIds.length > 0) {
        await handleSetStudentClasses(newStudent.id, classIds);
      }
    }
  };

  const handleUpdateStudent = async (updatedStudent: Student, classIds?: string[]) => {
    try {
      const updated = await studentApi.update(updatedStudent.id, {
        first_name: updatedStudent.first_name,
        last_name: updatedStudent.last_name,
        email: updatedStudent.email,
        phone: updatedStudent.phone,
        is_minor: updatedStudent.is_minor,
        guardian_name: updatedStudent.guardian_name,
        guardian_phone: updatedStudent.guardian_phone,
        course: updatedStudent.course,
        academic_year: updatedStudent.academic_year,
        school_name: updatedStudent.school_name,
        course_year: updatedStudent.course_year,
        status: updatedStudent.status,
      });
      setStudents((prev) =>
        prev.map((s) => (s.id === updated.id ? updated : s))
      );
      if (classIds !== undefined) {
        await handleSetStudentClasses(updatedStudent.id, classIds);
      }
    } catch (err) {
      console.error('Failed to update student via API:', err);
      setStudents((prev) =>
        prev.map((s) => (s.id === updatedStudent.id ? updatedStudent : s))
      );
      if (classIds !== undefined) {
        await handleSetStudentClasses(updatedStudent.id, classIds);
      }
    }
  };

  const handleReplaceClassSchedules = async (
    classId: string,
    newSlots: Omit<ClassSchedule, 'id' | 'class_id'>[]
  ) => {
    try {
      const saved = await classApi.replaceSchedules(classId, newSlots);
      setSchedules((prev) => [...prev.filter((s) => s.class_id !== classId), ...saved]);
    } catch (err) {
      console.error('Failed to replace class schedules via API:', err);
      const fallback: ClassSchedule[] = newSlots.map((slot, idx) => ({
        id: `cs-${Date.now()}-${idx}`,
        class_id: classId,
        day_of_week: slot.day_of_week,
        start_time: slot.start_time,
        end_time: slot.end_time,
        room: slot.room,
      }));
      setSchedules((prev) => [...prev.filter((s) => s.class_id !== classId), ...fallback]);
    }
  };

  const handleAddSchedule = async (
    classId: string,
    slot: Omit<ClassSchedule, 'id' | 'class_id'>
  ) => {
    try {
      const created = await classApi.addSchedule(classId, slot);
      setSchedules((prev) => [...prev, created]);
    } catch (err) {
      console.error('Failed to add schedule via API:', err);
      const fallback: ClassSchedule = {
        id: `cs-${Date.now()}`,
        class_id: classId,
        day_of_week: slot.day_of_week,
        start_time: slot.start_time,
        end_time: slot.end_time,
        room: slot.room,
      };
      setSchedules((prev) => [...prev, fallback]);
    }
  };

  const handleUpdateSchedule = async (
    classId: string,
    scheduleId: string,
    slot: Omit<ClassSchedule, 'id' | 'class_id'>
  ) => {
    try {
      const updated = await classApi.updateSchedule(classId, scheduleId, slot);
      setSchedules((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } catch (err) {
      console.error('Failed to update schedule via API:', err);
      setSchedules((prev) =>
        prev.map((s) => (s.id === scheduleId ? { ...s, ...slot } : s))
      );
    }
  };

  const handleDeleteSchedule = async (classId: string, scheduleId: string) => {
    try {
      await classApi.deleteSchedule(classId, scheduleId);
    } catch (err) {
      console.error('Failed to delete schedule via API:', err);
    }
    setSchedules((prev) => prev.filter((s) => s.id !== scheduleId));
  };

  const handleAddClass = async (
    newClass: ClassItem,
    classSchedules?: Omit<ClassSchedule, 'id' | 'class_id'>[]
  ) => {
    try {
      const created = await classApi.create({
        name: newClass.name,
        description: newClass.description,
        instructor_name: newClass.instructor_name,
        capacity: newClass.capacity,
        cost_per_session_cents: newClass.cost_per_session_cents,
        price_cents: newClass.price_cents,
        billing_period: newClass.billing_period,
        class_type: newClass.class_type,
        start_date: newClass.start_date,
        end_date: newClass.end_date,
        is_active: newClass.is_active,
      });
      setClasses((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
      if (classSchedules && classSchedules.length > 0) {
        await handleReplaceClassSchedules(created.id, classSchedules);
      }
    } catch (err) {
      console.error('Failed to create class via API:', err);
      setClasses((prev) => [newClass, ...prev]);
      if (classSchedules && classSchedules.length > 0) {
        await handleReplaceClassSchedules(newClass.id, classSchedules);
      }
    }
  };

  const handleUpdateClass = async (
    updatedClass: ClassItem,
    classSchedules?: Omit<ClassSchedule, 'id' | 'class_id'>[]
  ) => {
    try {
      const updated = await classApi.update(updatedClass.id, {
        name: updatedClass.name,
        description: updatedClass.description,
        instructor_name: updatedClass.instructor_name,
        capacity: updatedClass.capacity,
        cost_per_session_cents: updatedClass.cost_per_session_cents,
        price_cents: updatedClass.price_cents,
        billing_period: updatedClass.billing_period,
        class_type: updatedClass.class_type,
        start_date: updatedClass.start_date ?? '',
        end_date: updatedClass.end_date ?? '',
        is_active: updatedClass.is_active,
      });
      setClasses((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      if (classSchedules !== undefined) {
        await handleReplaceClassSchedules(updated.id, classSchedules);
      }
    } catch (err) {
      console.error('Failed to update class via API:', err);
      setClasses((prev) =>
        prev.map((c) => (c.id === updatedClass.id ? updatedClass : c))
      );
      if (classSchedules !== undefined) {
        await handleReplaceClassSchedules(updatedClass.id, classSchedules);
      }
    }
  };

  // Tab details for remaining secondary modules
  const tabDetails: Record<string, { title: string; desc: string; icon: any }> = {
    settings: {
      title: 'Academy System Settings',
      desc: 'Academy preferences, academic terms, room configurations, and system backups.',
      icon: Settings,
    },
  };

  // 1. If unauthenticated, show the Login page
  if (!currentUser) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  // 2. Role Admin: ONLY allowed to view, add, and manage users
  if (currentUser.role === 'admin') {
    return (
      <AdminUsersPage 
        currentUser={currentUser} 
        onLogout={handleLogout} 
        onUpdateCurrentUser={handleUpdateCurrentUser} 
      />
    );
  }

  // 3. Role Teacher: Full access to the whole academy application
  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Navigation Sidebar */}
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currentUser={currentUser}
        onLogout={handleLogout}
        studentCount={students.length}
        classCount={classes.length}
        dueInvoiceCount={dueInvoiceCount}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {dbStatus === 'disconnected' && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 text-amber-900 px-4 py-2.5 text-xs sm:text-sm flex items-center justify-between gap-3 sticky top-0 z-50 backdrop-blur-xs">
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
              </span>
              <span>
                <strong>Base de datos desconectada</strong> (disco externo o contenedor reiniciando). Reconectando automáticamente...
              </span>
            </div>
            <button
              onClick={() => loadLiveData()}
              disabled={isSyncing}
              className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded text-xs font-medium transition-colors cursor-pointer"
            >
              {isSyncing ? 'Conectando...' : 'Reintentar'}
            </button>
          </div>
        )}

        {/* Top Header */}
        <Header
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          onOpenNewStudent={() => setIsNewStudentOpen(true)}
          onOpenNewInvoice={() => setIsNewInvoiceOpen(true)}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          currentUser={currentUser}
          onLogout={handleLogout}
        />

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' ? (
            <DashboardPage
              searchQuery={searchQuery}
              isNewStudentOpen={isNewStudentOpen}
              setIsNewStudentOpen={setIsNewStudentOpen}
              isNewInvoiceOpen={isNewInvoiceOpen}
              setIsNewInvoiceOpen={setIsNewInvoiceOpen}
              onNavigateTab={(tab) => setActiveTab(tab)}
              invoices={invoices}
              onAddInvoice={handleAddInvoice}
              onMarkInvoicePaid={handleMarkInvoicePaid}
              students={students}
              onAddStudent={handleAddStudent}
              classes={classes}
              enrollments={enrollments}
            />
          ) : activeTab === 'students' ? (
            /* Students & Guardian Directory */
            <StudentsPage
              students={students}
              onAddStudent={handleAddStudent}
              onUpdateStudent={handleUpdateStudent}
              classes={classes}
              enrollments={enrollments}
              attendanceHistory={mockAttendanceHistory}
              onNavigateToBilling={() => setActiveTab('invoices')}
              onBatchGenerated={handleAddInvoices}
              onEnrollStudent={handleEnrollStudent}
              onUnenrollStudent={handleUnenrollStudent}
            />
          ) : activeTab === 'invoices' ? (
            /* Priority Billing & Invoicing Module */
            <BillingPage
              invoices={invoices}
              onAddInvoice={handleAddInvoice}
              onAddInvoices={handleAddInvoices}
              onMarkInvoicePaid={handleMarkInvoicePaid}
              classes={classes}
              students={students}
              enrollments={enrollments}
              schedules={schedules}
              attendanceHistory={mockAttendanceHistory}
            />
          ) : activeTab === 'classes' ? (
            /* Classes & Curriculum Management Module */
            <ClassesPage
              classes={classes}
              onAddClass={handleAddClass}
              onUpdateClass={handleUpdateClass}
              enrollments={enrollments}
              students={students}
              schedules={schedules}
              onEnrollStudent={handleEnrollStudent}
              onUnenrollStudent={handleUnenrollStudent}
            />
          ) : activeTab === 'schedule' ? (
            /* Weekly Timetable & Schedule Module */
            <SchedulePage
              classes={classes}
              schedules={schedules}
              students={students}
              enrollments={enrollments}
              onAddSchedule={handleAddSchedule}
              onUpdateSchedule={handleUpdateSchedule}
              onDeleteSchedule={handleDeleteSchedule}
            />
          ) : (
            /* Subpage placeholder for remaining modules */
            <div className="bg-white rounded-2xl border border-slate-200/80 p-8 shadow-2xs text-center space-y-4 max-w-xl mx-auto my-12">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mx-auto">
                {(() => {
                  const Icon = tabDetails[activeTab]?.icon || Settings;
                  return <Icon className="w-7 h-7" />;
                })()}
              </div>

              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {tabDetails[activeTab]?.title || 'Module'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md mx-auto">
                  {tabDetails[activeTab]?.desc}
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-xs text-slate-600 text-left">
                <span className="font-semibold text-slate-800 block mb-1">Module Pipeline:</span>
                This section connects to the backend REST endpoints (e.g. <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 text-indigo-600">/api/{activeTab}</code>).
              </div>

              <div className="pt-2">
                <button
                  onClick={() => setActiveTab('dashboard')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition-all"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Dashboard
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
