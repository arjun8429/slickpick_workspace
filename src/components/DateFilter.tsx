import { useId } from 'react'
import { datePeriods, type DateSelection } from '../hooks/useDateFilter'
import { todayIST } from '../lib/dateTime'
import { FormSelect } from './FormSelect'

const field = 'block min-h-12 w-full min-w-0 rounded-xl border border-border bg-white px-3 text-base'

export function DateFilter({ value, onChange, label = 'Visit date' }: {
  value: DateSelection; onChange: (value: DateSelection) => void; label?: string
}) {
  const id = useId()
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold">{label} (IST)</label>
      <FormSelect id={id} className={field} value={value.period} onChange={(event) => {
        const period = datePeriods.find((option) => option === event.target.value) ?? 'all'
        onChange({ ...value, period })
      }}>
        <option value="all">All dates</option>
        <option value="today">Today</option>
        <option value="yesterday">Yesterday</option>
        <option value="custom">Select date</option>
      </FormSelect>
      {value.period === 'custom' && (
        <input aria-label={`Select ${label.toLowerCase()}`} className={`${field} mt-2`} type="date" max={todayIST()} value={value.date}
          onChange={(event) => {
            if (event.target.validity.valid) onChange({ ...value, date: event.target.value })
          }} />
      )}
    </div>
  )
}
