import { useState } from 'react';
import { 
  X, 
  Mail, 
  Phone, 
  ShieldCheck, 
  BookOpen, 
  Calendar, 
  Receipt, 
  Edit3,
  GraduationCap,
  School,
  Plus,
  Trash2
} from 'lucide-react';
import type { Student, ClassItem, Enrollment, Attendance } from '../types';
import { formatDate } from '../utils/formatters';

interface StudentDetailModalProps {
  student: Student | null;
  onClose: () => void;
  onEdit: (student: Student) => void;
  onGenerateRecibo?: (student: Student) => void;
  enrollments: Enrollment[];
  classes: ClassItem[];
  attendanceHistory: Attendance[];
  onEnrollStudent?: (studentId: string, classId: string) => void;
  onUnenrollStudent?: (studentId: string, classId: string) => void;
}

export const StudentDetailModal: React.FC<StudentDetailModalProps> = ({
  student,
  onClose,
  onEdit,
  onGenerateRecibo,
  enrollments,
  classes,
  attendanceHistory,
  onEnrollStudent,
  onUnenrollStudent,
}) => {
  const [isAssigning, setIsAssigning] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState('');

  if (!student) return null;

  // Enrolled courses for this student
  const studentEnrollments = enrollments.filter(
    (e) => e.student_id === student.id && e.status === 'active'
  );
  const enrolledClasses = studentEnrollments
    .map((e) => classes.find((c) => c.id === e.class_id))
    .filter((c): c is ClassItem => !!c);

  // Available classes for new assignment
  const availableClasses = classes.filter(
    (c) => c.is_active && !studentEnrollments.some((e) => e.class_id === c.id)
  );

  // Student's attendance history
  const studentAttendance = attendanceHistory.filter(
    (a) => a.student_id === student.id
  );

  const presentCount = studentAttendance.filter((a) => a.status === 'present').length;
  const lateCount = studentAttendance.filter((a) => a.status === 'late').length;
  const absentCount = studentAttendance.filter((a) => a.status === 'absent').length;
  const excusedCount = studentAttendance.filter((a) => a.status === 'excused').length;
  const totalRecorded = studentAttendance.length;

  const attendanceRate = totalRecorded
    ? Math.round(((presentCount + lateCount * 0.8) / totalRecorded) * 100)
    : 100;

  const handleConfirmEnroll = () => {
    if (!selectedClassId || !onEnrollStudent) return;
    onEnrollStudent(student.id, selectedClassId);
    setSelectedClassId('');
    setIsAssigning(false);
  };

  const handleConfirmUnenroll = (classId: string, className: string) => {
    if (!onUnenrollStudent) return;
    if (confirm(`¿Desmatricular a ${student.first_name} de "${className}"?`)) {
      onUnenrollStudent(student.id, classId);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div 
        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Student Identity Banner */}
        <div className="p-6 bg-gradient-to-r from-indigo-50/80 via-slate-50 to-purple-50/80 border-b border-slate-100 flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-600 text-white font-bold text-lg flex items-center justify-center shadow-md">
              {student.first_name[0]}{student.last_name[0]}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-slate-900">
                  {student.first_name} {student.last_name}
                </h3>
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  student.status === 'active' 
                    ? 'bg-emerald-100 text-emerald-800' 
                    : 'bg-slate-200 text-slate-700'
                }`}>
                  {student.status}
                </span>
              </div>

              {/* Distinguish Adult vs Minor */}
              <div className="flex items-center gap-2 mt-1">
                {student.is_minor || student.guardian_name ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Menor de edad (Requiere Tutor)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    Mayor de edad (+18)
                  </span>
                )}
                <span className="text-xs text-slate-400">
                  Registrado el {formatDate(student.created_at)}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
          {/* Academic Profile Info Card */}
          {(student.course || student.academic_year || student.school_name || student.course_year) && (
            <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-100 space-y-1.5">
              <span className="text-[11px] font-bold text-indigo-900 uppercase tracking-wider block flex items-center gap-1">
                <GraduationCap className="w-3.5 h-3.5 text-indigo-600" />
                Estudios y Centro Educativo
              </span>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {student.course && (
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-950 shadow-2xs">
                    {student.course}
                  </span>
                )}
                {student.academic_year && (
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-800 shadow-2xs">
                    {student.academic_year}
                  </span>
                )}
                {student.school_name && (
                  <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-white/80 border border-slate-200 text-slate-700 flex items-center gap-1 shadow-2xs">
                    <School className="w-3 h-3 text-slate-400" />
                    {student.school_name}
                  </span>
                )}
                {!student.course && !student.academic_year && student.course_year && (
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-950 shadow-2xs">
                    {student.course_year}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Contact Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Student Direct Contact */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Contacto Directo del Alumno
              </span>
              <div className="flex items-center gap-2 text-xs text-slate-800">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-mono select-all truncate">{student.email}</span>
              </div>
              {student.phone ? (
                <div className="flex items-center gap-2 text-xs text-slate-800">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{student.phone}</span>
                </div>
              ) : (
                <div className="text-[11px] text-slate-400 italic">
                  Sin teléfono directo registrado
                </div>
              )}
            </div>

            {/* Guardian Info */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Tutor Legal / Responsable
              </span>
              {student.guardian_name ? (
                <>
                  <div className="text-xs font-bold text-slate-900">
                    {student.guardian_name}
                  </div>
                  {student.guardian_phone ? (
                    <div className="flex items-center gap-2 text-xs text-slate-700">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{student.guardian_phone}</span>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400 italic">
                      Sin teléfono de tutor registrado
                    </div>
                  )}
                </>
              ) : (
                <div className="text-xs text-emerald-700 font-medium">
                  No aplica. El alumno es mayor de edad y gestiona sus cobros directamente.
                </div>
              )}
            </div>
          </div>

          {/* Attendance Stats Summary */}
          <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-indigo-500" />
                Attendance & Participation ({attendanceRate}%)
              </span>
              <span className="text-xs text-slate-400">
                {totalRecorded} total session logs
              </span>
            </div>

            {/* Progress bar */}
            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
              <div 
                className={`h-full rounded-full transition-all ${
                  attendanceRate >= 90 ? 'bg-emerald-500' : attendanceRate >= 75 ? 'bg-amber-500' : 'bg-rose-500'
                }`}
                style={{ width: `${attendanceRate}%` }}
              />
            </div>

            <div className="grid grid-cols-4 gap-2 text-center text-xs pt-1">
              <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-100">
                <span className="block text-[10px] text-emerald-800 font-medium">Present</span>
                <span className="text-base font-bold text-emerald-700">{presentCount}</span>
              </div>
              <div className="p-2 rounded-lg bg-amber-50 border border-amber-100">
                <span className="block text-[10px] text-amber-800 font-medium">Late</span>
                <span className="text-base font-bold text-amber-700">{lateCount}</span>
              </div>
              <div className="p-2 rounded-lg bg-rose-50 border border-rose-100">
                <span className="block text-[10px] text-rose-800 font-medium">Absent</span>
                <span className="text-base font-bold text-rose-700">{absentCount}</span>
              </div>
              <div className="p-2 rounded-lg bg-sky-50 border border-sky-100">
                <span className="block text-[10px] text-sky-800 font-medium">Excused</span>
                <span className="text-base font-bold text-sky-700">{excusedCount}</span>
              </div>
            </div>

            {absentCount > 0 && (
              <p className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200">
                Notice: {absentCount} unexcused absence(s) are recorded as billable in student tuition recibos.
              </p>
            )}
          </div>

          {/* Enrolled Courses & Assign Action */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-indigo-500" />
                Clases y Asignaturas Asignadas ({enrolledClasses.length})
              </span>
              {onEnrollStudent && availableClasses.length > 0 && !isAssigning && (
                <button
                  type="button"
                  onClick={() => setIsAssigning(true)}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  + Asignar a Clase
                </button>
              )}
            </div>

            {/* Inline Assign Box */}
            {isAssigning && (
              <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2 animate-in fade-in duration-150">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-950">
                    Seleccionar Clase para Matricular
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAssigning(false);
                      setSelectedClassId('');
                    }}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="flex-1 text-xs bg-white border border-indigo-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">-- Elige una clase --</option>
                    {availableClasses.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name} ({cls.class_type === 'individual' ? 'Según asistencia' : 'Tarifa fija'} • ${cls.cost_per_session_cents / 100}/sesión)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedClassId}
                    onClick={handleConfirmEnroll}
                    className="px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg shadow-sm transition-all cursor-pointer"
                  >
                    Matricular
                  </button>
                </div>
              </div>
            )}

            {enrolledClasses.length === 0 ? (
              <p className="text-xs text-slate-400 italic p-3 bg-slate-50 rounded-lg">
                No hay clases asignadas actualmente a este alumno.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {enrolledClasses.map((c) => (
                  <div key={c.id} className="p-3 bg-white hover:bg-slate-50/60 flex items-center justify-between transition-colors">
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900">{c.name}</h4>
                      <p className="text-[11px] text-slate-500">
                        {c.instructor_name ? `Prof. ${c.instructor_name}` : 'Sin profesor'} • {c.class_type === 'individual' ? 'Según asistencia' : 'Tarifa fija'} • Tarifa: ${c.cost_per_session_cents / 100} / sesión
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Matriculado
                      </span>
                      {onUnenrollStudent && (
                        <button
                          type="button"
                          onClick={() => handleConfirmUnenroll(c.id, c.name)}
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
            onClick={() => onEdit(student)}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-indigo-600 bg-white border border-slate-200 hover:border-indigo-300 rounded-lg shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Editar Ficha
          </button>

          <div className="flex items-center gap-2">
            {onGenerateRecibo && (
              <button
                onClick={() => {
                  onGenerateRecibo(student);
                  onClose();
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                Generar Recibo
              </button>
            )}
            <button
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
