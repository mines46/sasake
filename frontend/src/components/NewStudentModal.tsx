import { useState } from 'react';
import { X, UserPlus, Shield, UserCheck, GraduationCap, School, BookOpen } from 'lucide-react';
import type { Student, StudentStatus, ClassItem } from '../types';

interface NewStudentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateStudent: (student: Student, classIds?: string[]) => void;
  studentToEdit?: Student | null;
  classes?: ClassItem[];
  initialClassIds?: string[];
}

interface FormInnerProps {
  studentToEdit?: Student | null;
  classes?: ClassItem[];
  initialClassIds?: string[];
  onSubmit: (student: Student, classIds: string[]) => void;
  onClose: () => void;
}

const StudentFormInner: React.FC<FormInnerProps> = ({
  studentToEdit,
  classes = [],
  initialClassIds = [],
  onSubmit,
  onClose,
}) => {
  const [firstName, setFirstName] = useState(studentToEdit?.first_name || '');
  const [lastName, setLastName] = useState(studentToEdit?.last_name || '');
  const [email, setEmail] = useState(studentToEdit?.email || '');
  const [phone, setPhone] = useState(studentToEdit?.phone || '');
  const [course, setCourse] = useState(studentToEdit?.course || studentToEdit?.course_year || '');
  const [academicYear, setAcademicYear] = useState(studentToEdit?.academic_year || '');
  const [schoolName, setSchoolName] = useState(studentToEdit?.school_name || '');
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>(initialClassIds);
  
  // Default to false (most students are adults over 18)
  const [isMinor, setIsMinor] = useState<boolean>(
    studentToEdit?.is_minor !== undefined
      ? studentToEdit.is_minor
      : Boolean(studentToEdit?.guardian_name && studentToEdit.guardian_name.trim() !== '')
  );

  const [guardianName, setGuardianName] = useState(studentToEdit?.guardian_name || '');
  const [guardianPhone, setGuardianPhone] = useState(studentToEdit?.guardian_phone || '');
  const [status, setStatus] = useState<StudentStatus>(studentToEdit?.status || 'active');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (isMinor && !guardianName.trim()) {
      alert('Al marcar que el alumno requiere tutor legal o es menor de edad, es necesario ingresar el nombre del tutor.');
      return;
    }

    const studentData: Student = {
      id: studentToEdit ? studentToEdit.id : `std-${Date.now()}`,
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim() || undefined,
      is_minor: isMinor,
      guardian_name: isMinor ? (guardianName.trim() || undefined) : undefined,
      guardian_phone: isMinor ? (guardianPhone.trim() || undefined) : undefined,
      course: course.trim() || undefined,
      academic_year: academicYear.trim() || undefined,
      school_name: schoolName.trim() || undefined,
      course_year: course.trim() ? (academicYear.trim() ? `${course.trim()} (${academicYear.trim()})` : course.trim()) : undefined,
      status,
      created_at: studentToEdit ? studentToEdit.created_at : new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    onSubmit(studentData, selectedClassIds);
  };

  return (
    <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[85vh] overflow-y-auto">
      {/* Student Personal Info */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Nombre *
          </label>
          <input
            type="text"
            required
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="ej. Elena"
            className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Apellidos *
          </label>
          <input
            type="text"
            required
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="ej. Rostova"
            className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Email del Alumno *
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="elena@encina.com"
            className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Teléfono del Alumno
          </label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+34 611 234 567"
            className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>
      </div>

      {studentToEdit && (
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Estado del Alumno
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as StudentStatus)}
            className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="active">Activo (Active)</option>
            <option value="inactive">Inactivo (Inactive)</option>
            <option value="suspended">Suspendido (Suspended)</option>
          </select>
        </div>
      )}

      {/* Academic Background / Course, Year & School */}
      <div className="space-y-2.5 pt-1">
        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block flex items-center gap-1.5">
          <GraduationCap className="w-4 h-4 text-indigo-600" />
          Información Académica (Estudios, Año y Centro)
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Curso / Grado / Estudios
            </label>
            <input
              type="text"
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              placeholder="ej. Grado Biología, Bachillerato..."
              className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Año / Nivel
            </label>
            <input
              type="text"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              placeholder="ej. 2º año, 4º, 1º..."
              className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
              <School className="w-3.5 h-3.5 text-slate-400" />
              Centro / Universidad / Instituto
            </label>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="ej. ULE, IES Virgen Blanca..."
              className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Class Enrollments Section */}
      {classes && classes.length > 0 && (
        <div className="space-y-2 pt-1 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-indigo-600" />
              Asignación a Clases ({selectedClassIds.length} seleccionada{selectedClassIds.length === 1 ? '' : 's'})
            </span>
            <span className="text-[11px] text-slate-400">
              Selecciona las clases en las que matricular al alumno
            </span>
          </div>

          <div className="max-h-44 overflow-y-auto space-y-1.5 border border-slate-200 rounded-xl p-2 bg-slate-50/50">
            {classes.filter((c) => c.is_active).map((cls) => {
              const isSelected = selectedClassIds.includes(cls.id);
              return (
                <label
                  key={cls.id}
                  className={`flex items-center justify-between p-2 rounded-lg border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-50/90 border-indigo-200 text-indigo-950 font-medium'
                      : 'bg-white border-slate-200/80 hover:bg-slate-100/70 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedClassIds((prev) => [...prev, cls.id]);
                        } else {
                          setSelectedClassIds((prev) => prev.filter((id) => id !== cls.id));
                        }
                      }}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">{cls.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {cls.instructor_name ? `Prof. ${cls.instructor_name}` : 'Sin profesor'} • {cls.class_type === 'individual' ? 'Según asistencia' : 'Tarifa fija'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-mono font-bold text-indigo-600">
                      ${cls.cost_per_session_cents / 100}
                    </span>
                    <span className="text-[10px] text-slate-400 ml-0.5">/sesión</span>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Minor vs Adult Selection */}
      <div className="p-3.5 bg-slate-50 border border-slate-200/90 rounded-xl space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-indigo-600" />
            Régimen de Tutoría y Mayoría de Edad
          </span>
          <span className="text-[11px] text-slate-500">
            {isMinor ? 'Requiere tutor legal' : 'Adulto independiente (+18)'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setIsMinor(false)}
            className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
              !isMinor
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold shadow-2xs'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
              Mayor de Edad (+18)
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Sin tutor. Datos de contacto directos.
            </div>
          </button>

          <button
            type="button"
            onClick={() => setIsMinor(true)}
            className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
              isMinor
                ? 'bg-amber-50 border-amber-300 text-amber-900 font-semibold shadow-2xs'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <Shield className="w-3.5 h-3.5 text-amber-600" />
              Menor de Edad (con Tutor)
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Requiere datos del tutor para recibos.
            </div>
          </button>
        </div>
      </div>

      {/* Guardian Fields (If Minor) */}
      {isMinor && (
        <div className="p-3.5 bg-amber-50/60 border border-amber-200/80 rounded-xl space-y-3 animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-amber-600" />
            <span className="text-xs font-bold text-amber-900">
              Datos del Padre, Madre o Tutor Legal
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nombre y Apellidos del Tutor *
              </label>
              <input
                type="text"
                required={isMinor}
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="ej. Mikhail Rostov"
                className="w-full text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Teléfono de Contacto del Tutor
              </label>
              <input
                type="tel"
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
                placeholder="+34 611 234 500"
                className="w-full text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>
        </div>
      )}

      {/* Form Actions */}
      <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition-all cursor-pointer"
        >
          {studentToEdit ? 'Guardar Cambios' : 'Registrar Alumno'}
        </button>
      </div>
    </form>
  );
};

export const NewStudentModal: React.FC<NewStudentModalProps> = ({
  isOpen,
  onClose,
  onCreateStudent,
  studentToEdit,
  classes = [],
  initialClassIds = [],
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div 
        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {studentToEdit ? 'Editar Ficha de Alumno' : 'Registrar Nuevo Alumno'}
              </h3>
              <p className="text-xs text-slate-500">
                {studentToEdit ? 'Actualizar información del alumno y clases asignadas' : 'Ficha de contacto del alumno y asignación a clases'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Inner Form */}
        <StudentFormInner
          key={studentToEdit ? studentToEdit.id : 'new'}
          studentToEdit={studentToEdit}
          classes={classes}
          initialClassIds={initialClassIds}
          onSubmit={(data, classIds) => {
            onCreateStudent(data, classIds);
            onClose();
          }}
          onClose={onClose}
        />
      </div>
    </div>
  );
};
