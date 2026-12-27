import { useState } from 'react';
import { 
  X, 
  BookOpen, 
  Users, 
  DollarSign, 
  Clock, 
  MapPin, 
  Edit3, 
  CheckCircle2, 
  Calendar,
  Plus,
  Trash2
} from 'lucide-react';
import type { ClassItem, Enrollment, Student, ClassSchedule } from '../types';
import { formatCents, formatTime, formatDateSpanish, getDayName, formatStudentAcademicInfo } from '../utils/formatters';

interface ClassDetailModalProps {
  classItem: ClassItem | null;
  onClose: () => void;
  onEdit: (cls: ClassItem) => void;
  onTakeAttendance?: (cls: ClassItem) => void;
  enrollments: Enrollment[];
  students: Student[];
  schedules: ClassSchedule[];
  onEnrollStudent?: (studentId: string, classId: string) => void;
  onUnenrollStudent?: (studentId: string, classId: string) => void;
}

export const ClassDetailModal: React.FC<ClassDetailModalProps> = ({
  classItem,
  onClose,
  onEdit,
  onTakeAttendance,
  enrollments,
  students,
  schedules,
  onEnrollStudent,
  onUnenrollStudent,
}) => {
  const [isAssigning, setIsAssigning] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState('');

  if (!classItem) return null;

  // Filter enrollments for this class
  const classEnrollments = enrollments.filter(
    (e) => e.class_id === classItem.id && e.status === 'active'
  );

  // Retrieve student objects for enrolled students
  const enrolledStudents = classEnrollments
    .map((e) => students.find((s) => s.id === e.student_id))
    .filter((s): s is Student => !!s);

  // Available students not yet enrolled in this class
  const availableStudents = students.filter(
    (s) => s.status === 'active' && !classEnrollments.some((e) => e.student_id === s.id)
  );

  const fillRatio = Math.round((classEnrollments.length / classItem.capacity) * 100);
  const isNearCapacity = fillRatio >= 90;

  // Filter weekly schedules
  const classSchedules = schedules.filter((s) => s.class_id === classItem.id);

  const handleConfirmEnroll = () => {
    if (!selectedStudentId || !onEnrollStudent) return;
    onEnrollStudent(selectedStudentId, classItem.id);
    setSelectedStudentId('');
    setIsAssigning(false);
  };

  const handleConfirmUnenroll = (studentId: string, studentName: string) => {
    if (!onUnenrollStudent) return;
    if (confirm(`¿Desmatricular a "${studentName}" de esta clase?`)) {
      onUnenrollStudent(studentId, classItem.id);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div 
        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-6 bg-gradient-to-r from-indigo-50/80 via-slate-50 to-purple-50/80 border-b border-slate-100 flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-600 text-white font-bold text-lg flex items-center justify-center shadow-md">
              <BookOpen className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-slate-900">
                  {classItem.name}
                </h3>
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  classItem.is_active 
                    ? 'bg-emerald-100 text-emerald-800' 
                    : 'bg-slate-200 text-slate-700'
                }`}>
                  {classItem.is_active ? 'Active' : 'Archived'}
                </span>
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  classItem.class_type === 'individual'
                    ? 'bg-purple-100 text-purple-800'
                    : 'bg-blue-100 text-blue-800'
                }`}>
                  {classItem.class_type === 'individual' ? 'Según asistencia' : 'Tarifa fija'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Instructor: <strong>{classItem.instructor_name || 'Sin profesor asignado'}</strong>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/50 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
          {/* Description */}
          {classItem.description && (
            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
              {classItem.description}
            </p>
          )}

          {/* Pricing & Capacity Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Session Rate Card */}
            <div className="p-4 rounded-xl bg-gradient-to-r from-indigo-50/90 to-purple-50/70 border border-indigo-100 space-y-1.5">
              <span className="text-[11px] font-bold text-indigo-950 uppercase tracking-wider block flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5 text-indigo-600" />
                Session Billing Rate (Recibos)
              </span>
              <div className="text-2xl font-black text-indigo-700 font-mono">
                {formatCents(classItem.cost_per_session_cents)}
                <span className="text-xs font-normal text-slate-500 ml-1">/ session</span>
              </div>
              <p className="text-[11px] text-slate-600">
                Tuition bills calculated per attended session + unexcused absences.
              </p>
            </div>

            {/* Capacity Card */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  Capacity Utilization
                </span>
                <span className={`text-xs font-bold ${isNearCapacity ? 'text-amber-600' : 'text-slate-700'}`}>
                  {classEnrollments.length} / {classItem.capacity} Enrolled ({fillRatio}%)
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    isNearCapacity ? 'bg-amber-500' : 'bg-indigo-600'
                  }`}
                  style={{ width: `${Math.min(fillRatio, 100)}%` }}
                />
              </div>

              <p className="text-[11px] text-slate-500">
                {classItem.capacity - classEnrollments.length > 0
                  ? `${classItem.capacity - classEnrollments.length} seat(s) available for new enrollments`
                  : 'Course is at maximum capacity'}
              </p>
            </div>
          </div>

          {/* Weekly Timetable Slots */}
          <div className="space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-indigo-500" />
                Horario Semanal ({classSchedules.length})
              </span>
              {(classItem.start_date || classItem.end_date) && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <Calendar className="w-3 h-3" />
                  {classItem.start_date ? formatDateSpanish(classItem.start_date) : 'Sin inicio'}
                  {' – '}
                  {classItem.end_date ? formatDateSpanish(classItem.end_date) : 'Sin fin'}
                </span>
              )}
            </div>

            {classSchedules.length === 0 ? (
              <p className="text-xs text-slate-400 italic p-3 bg-slate-50 rounded-lg">
                No recurring timetable slots configured for this class yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {classSchedules.map((sch) => (
                  <div key={sch.id} className="p-3 bg-white flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        {getDayName(sch.day_of_week)}
                      </span>
                      <div className="flex items-center gap-1 text-slate-500 text-xs">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>{formatTime(sch.start_time)} – {formatTime(sch.end_time)}</span>
                      </div>
                    </div>
                    {sch.room && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-1 rounded-md">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        {sch.room}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Enrolled Students Roster */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                <Users className="w-4 h-4 text-indigo-500" />
                Alumnos Matriculados ({enrolledStudents.length} / {classItem.capacity})
              </span>
              {onEnrollStudent && availableStudents.length > 0 && !isAssigning && (
                <button
                  type="button"
                  onClick={() => setIsAssigning(true)}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  + Matricular Alumno
                </button>
              )}
            </div>

            {/* Inline Add Student Box */}
            {isAssigning && (
              <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2 animate-in fade-in duration-150">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-950">
                    Seleccionar Alumno para Matricular en esta Clase
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAssigning(false);
                      setSelectedStudentId('');
                    }}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="flex-1 text-xs bg-white border border-indigo-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">-- Elige un alumno --</option>
                    {availableStudents.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.first_name} {st.last_name} {formatStudentAcademicInfo(st) ? `(${formatStudentAcademicInfo(st)})` : `(${st.email})`}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedStudentId}
                    onClick={handleConfirmEnroll}
                    className="px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg shadow-sm transition-all cursor-pointer"
                  >
                    Matricular
                  </button>
                </div>
              </div>
            )}

            {enrolledStudents.length === 0 ? (
              <p className="text-xs text-slate-400 italic p-4 bg-slate-50 rounded-lg border border-dashed border-slate-200 text-center">
                No hay alumnos matriculados actualmente en esta clase.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {enrolledStudents.map((st) => (
                  <div key={st.id} className="p-3 bg-white hover:bg-slate-50/70 transition-colors flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center">
                        {st.first_name[0]}{st.last_name[0]}
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 text-xs sm:text-sm">
                          {st.first_name} {st.last_name}
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                          <span>{st.email}</span>
                          {formatStudentAcademicInfo(st) && (
                            <span>• {formatStudentAcademicInfo(st)}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {st.guardian_name && (
                        <div className="text-right text-[11px] text-slate-500 hidden sm:block">
                          Tutor: <strong>{st.guardian_name}</strong>
                        </div>
                      )}
                      {onUnenrollStudent && (
                        <button
                          type="button"
                          onClick={() => handleConfirmUnenroll(st.id, `${st.first_name} ${st.last_name}`)}
                          title="Desmatricular alumno de esta clase"
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Modal Actions Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <button
            onClick={() => onEdit(classItem)}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-indigo-600 bg-white border border-slate-200 hover:border-indigo-300 rounded-lg shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Edit Class
          </button>

          <div className="flex items-center gap-2">
            {onTakeAttendance && (
              <button
                onClick={() => {
                  onTakeAttendance(classItem);
                  onClose();
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Take Attendance
              </button>
            )}
            <button
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
