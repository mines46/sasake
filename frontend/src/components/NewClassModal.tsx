import { useState } from 'react';
import { X, BookOpen, DollarSign, Users, Sparkles, Layers, UserCheck, Calendar, Clock, Plus, Trash2 } from 'lucide-react';
import type { ClassItem, BillingPeriod, ClassType, ClassSchedule } from '../types';

const DAY_OPTIONS = [
  { value: 1, label: 'Lunes' },
  { value: 2, label: 'Martes' },
  { value: 3, label: 'Miércoles' },
  { value: 4, label: 'Jueves' },
  { value: 5, label: 'Viernes' },
  { value: 6, label: 'Sábado' },
  { value: 7, label: 'Domingo' },
];

export interface DraftScheduleSlot {
  day_of_week: number;
  start_time: string; // HH:MM
  end_time: string; // HH:MM
}

function toInputTime(t: string): string {
  if (!t) return '09:00';
  const parts = t.split(':');
  return parts.length >= 2 ? `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}` : t;
}

function toApiTime(t: string): string {
  if (!t) return '09:00:00';
  const parts = t.split(':');
  if (parts.length === 2) return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}:00`;
  return t;
}

interface NewClassModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateClass: (newClass: ClassItem, schedules?: Omit<ClassSchedule, 'id' | 'class_id'>[]) => void;
  classToEdit?: ClassItem | null;
  initialSchedules?: ClassSchedule[];
}

interface ClassFormInnerProps {
  classToEdit?: ClassItem | null;
  initialSchedules?: ClassSchedule[];
  onSubmit: (cls: ClassItem, schedules: Omit<ClassSchedule, 'id' | 'class_id'>[]) => void;
  onClose: () => void;
}

const ClassFormInner: React.FC<ClassFormInnerProps> = ({
  classToEdit,
  initialSchedules = [],
  onSubmit,
  onClose,
}) => {
  const [name, setName] = useState(classToEdit?.name || '');
  const [description, setDescription] = useState(classToEdit?.description || '');
  const [instructorName, setInstructorName] = useState(classToEdit?.instructor_name || '');
  const [capacity, setCapacity] = useState(classToEdit ? String(classToEdit.capacity) : '15');
  const [classType, setClassType] = useState<ClassType>(classToEdit?.class_type || 'group');
  const [startDate, setStartDate] = useState(classToEdit?.start_date || '');
  const [endDate, setEndDate] = useState(classToEdit?.end_date || '');
  const [scheduleSlots, setScheduleSlots] = useState<DraftScheduleSlot[]>(() =>
    initialSchedules.map((s) => ({
      day_of_week: s.day_of_week,
      start_time: toInputTime(s.start_time),
      end_time: toInputTime(s.end_time),
    }))
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [costPerSessionDollars, setCostPerSessionDollars] = useState(
    classToEdit ? (classToEdit.cost_per_session_cents / 100).toFixed(2) : '25.00'
  );
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>(
    classToEdit?.billing_period || 'monthly'
  );
  const [isActive, setIsActive] = useState<boolean>(
    classToEdit ? classToEdit.is_active : true
  );

  const handleAddSlot = () => {
    setScheduleSlots((prev) => [
      ...prev,
      { day_of_week: 1, start_time: '16:00', end_time: '17:30' },
    ]);
  };

  const handleUpdateSlot = (index: number, patch: Partial<DraftScheduleSlot>) => {
    setScheduleSlots((prev) =>
      prev.map((slot, i) => (i === index ? { ...slot, ...patch } : slot))
    );
  };

  const handleRemoveSlot = (index: number) => {
    setScheduleSlots((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (startDate && endDate && endDate < startDate) {
      setValidationError('La fecha de fin no puede ser anterior a la fecha de inicio.');
      return;
    }

    for (const slot of scheduleSlots) {
      if (!slot.start_time || !slot.end_time || slot.end_time <= slot.start_time) {
        setValidationError('En cada franja horaria, la hora de fin debe ser posterior a la hora de inicio.');
        return;
      }
    }

    const costCents = Math.round(parseFloat(costPerSessionDollars || '0') * 100);

    const classData: ClassItem = {
      id: classToEdit ? classToEdit.id : `cls-${Date.now()}`,
      name: name.trim(),
      description: description.trim() || undefined,
      instructor_name: instructorName.trim() || undefined,
      capacity: parseInt(capacity, 10) || 15,
      cost_per_session_cents: costCents,
      price_cents: costCents * 8, // Standard estimate for 8 sessions/month
      billing_period: billingPeriod,
      class_type: classType,
      start_date: startDate || undefined,
      end_date: endDate || undefined,
      is_active: isActive,
      created_at: classToEdit ? classToEdit.created_at : new Date().toISOString(),
    };

    const apiSchedules: Omit<ClassSchedule, 'id' | 'class_id'>[] = scheduleSlots.map((s) => ({
      day_of_week: s.day_of_week,
      start_time: toApiTime(s.start_time),
      end_time: toApiTime(s.end_time),
    }));

    onSubmit(classData, apiSchedules);
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
      {validationError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
          {validationError}
        </div>
      )}
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          Class / Course Title *
        </label>
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Advanced Robotics & Microcontrollers"
          className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-medium"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          Course Description & Syllabus Summary
        </label>
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Brief description of the course, target skill levels, prerequisites..."
          className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Assigned Instructor
          </label>
          <input
            type="text"
            value={instructorName}
            onChange={(e) => setInstructorName(e.target.value)}
            placeholder="e.g. Sarah Jenkins"
            className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Max Student Capacity
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
              <Users className="w-3.5 h-3.5" />
            </span>
            <input
              type="number"
              min="1"
              max="100"
              required
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Class Modality & Billing Rule */}
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
          Class Modality & Billing Rule *
        </label>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setClassType('group')}
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              classType === 'group'
                ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950 ring-2 ring-indigo-500/20'
                : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50 text-slate-700'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold text-xs">
              <Layers className="w-3.5 h-3.5 text-indigo-600" />
              <span>Tarifa fija</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1 leading-snug">
              Cobro mensual por adelantado de todas las sesiones del mes.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setClassType('individual')}
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              classType === 'individual'
                ? 'border-purple-600 bg-purple-50/70 text-purple-950 ring-2 ring-purple-500/20'
                : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50 text-slate-700'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold text-xs">
              <UserCheck className="w-3.5 h-3.5 text-purple-600" />
              <span>Según asistencia</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1 leading-snug">
              Cobro según asistencias registradas (asistidas + faltas sin justificar).
            </p>
          </button>
        </div>
      </div>

      {/* Class Start & End Dates + Weekly Timetable */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Calendar className="w-4 h-4 text-indigo-600" />
            <span>Fechas del Curso y Horario Semanal</span>
          </div>
          <span className="text-[11px] text-slate-400">Visible en Horario</span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Fecha de inicio
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full text-xs sm:text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Fecha de fin
            </label>
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full text-xs sm:text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Weekly Slots Builder */}
        <div className="pt-2 border-t border-slate-200/80 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-500" />
              Franjas horarias ({scheduleSlots.length})
            </span>
            <button
              type="button"
              onClick={handleAddSlot}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Añadir franja
            </button>
          </div>

          {scheduleSlots.length === 0 ? (
            <p className="text-[11px] text-slate-400 italic py-1.5">
              Sin horario asignado todavía. Pulsa «Añadir franja» para configurar los días y horas.
            </p>
          ) : (
            <div className="space-y-2">
              {scheduleSlots.map((slot, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200"
                >
                  <select
                    value={slot.day_of_week}
                    onChange={(e) =>
                      handleUpdateSlot(idx, { day_of_week: Number(e.target.value) })
                    }
                    className="col-span-5 text-xs bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 text-slate-900 font-medium focus:outline-none focus:border-indigo-500"
                  >
                    {DAY_OPTIONS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="time"
                    value={slot.start_time}
                    onChange={(e) => handleUpdateSlot(idx, { start_time: e.target.value })}
                    required
                    className="col-span-3 text-xs bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 text-slate-900 font-mono focus:outline-none focus:border-indigo-500"
                  />
                  <input
                    type="time"
                    value={slot.end_time}
                    onChange={(e) => handleUpdateSlot(idx, { end_time: e.target.value })}
                    required
                    className="col-span-3 text-xs bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 text-slate-900 font-mono focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveSlot(idx)}
                    title="Eliminar franja"
                    className="col-span-1 flex items-center justify-center p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Priority Session-Based Billing Setting */}
      <div className="p-4 rounded-xl bg-gradient-to-r from-indigo-50/90 to-purple-50/60 border border-indigo-100 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-950">
          <DollarSign className="w-4 h-4 text-indigo-600" />
          Session-Based Tuition Rate (Used for Recibos)
        </div>
        <p className="text-[11px] text-slate-600 leading-normal">
          This base fee is charged per attended session (including unexcused absences) when calculating student invoices.
        </p>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Cost Per Session (USD) *
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-sm">
                $
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={costPerSessionDollars}
                onChange={(e) => setCostPerSessionDollars(e.target.value)}
                className="w-full pl-7 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Billing Period
            </label>
            <select
              value={billingPeriod}
              onChange={(e) => setBillingPeriod(e.target.value as BillingPeriod)}
              className="w-full text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="monthly">Monthly Recurring</option>
              <option value="hourly">Hourly Rate</option>
              <option value="course">Entire Course Package</option>
            </select>
          </div>
        </div>
      </div>

      {/* Active Toggle */}
      <div className="flex items-center gap-2 pt-1">
        <input
          type="checkbox"
          id="is_active"
          checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)}
          className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
        />
        <label htmlFor="is_active" className="text-xs font-medium text-slate-700 cursor-pointer">
          Class is currently active and open for student enrollments
        </label>
      </div>

      {/* Form Actions */}
      <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition-all"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {classToEdit ? 'Save Changes' : 'Create Class'}
        </button>
      </div>
    </form>
  );
};

export const NewClassModal: React.FC<NewClassModalProps> = ({
  isOpen,
  onClose,
  onCreateClass,
  classToEdit,
  initialSchedules = [],
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div 
        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {classToEdit ? 'Edit Class Details' : 'Create New Class'}
              </h3>
              <p className="text-xs text-slate-500">
                {classToEdit ? 'Update course specifications, dates & weekly timetable' : 'Specify course details, dates, timetable & cost per session'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Inner Form keyed to class ID or 'new' to prevent state mismatch */}
        <ClassFormInner
          key={classToEdit ? `${classToEdit.id}-${initialSchedules.length}` : 'new'}
          classToEdit={classToEdit}
          initialSchedules={initialSchedules}
          onSubmit={(cls, schedules) => {
            onCreateClass(cls, schedules);
            onClose();
          }}
          onClose={onClose}
        />
      </div>
    </div>
  );
};
