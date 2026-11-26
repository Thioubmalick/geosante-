import { Crosshair, LocateFixed, MapPin, X } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '../hooks/ToastContext'
import { useUserLocation } from '../hooks/UserLocationContext'
import { Spinner } from './ui/States'
import { ZoneSelect } from './ui/ZoneSelect'

/**
 * Bouton « Me localiser » + repli manuel : si la géolocalisation est refusée ou
 * indisponible, l'utilisateur choisit un département puis, s'il le souhaite, une commune.
 */
export function LocatePanel({ compact = false }: { compact?: boolean }) {
  const { location, status, errorMessage, locate, setManualLocation, clear } = useUserLocation()
  const notify = useToast()
  const [manualOpen, setManualOpen] = useState(false)
  const [department, setDepartment] = useState<{ id: number; name: string } | null>(null)
  const [communeId, setCommuneId] = useState<number | null>(null)

  const handleLocate = async () => {
    const result = await locate()
    if (result) {
      setManualOpen(false)
      notify(
        `Position trouvée${result.accuracy ? ` (précision ± ${Math.round(result.accuracy)} m)` : ''}.`,
        'success',
      )
    }
  }

  const showManual = manualOpen || status === 'error'

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleLocate}
          disabled={status === 'locating'}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:opacity-70"
        >
          {status === 'locating' ? <Spinner className="size-4 text-white" /> : <LocateFixed className="size-4" aria-hidden="true" />}
          {status === 'locating' ? 'Localisation...' : 'Me localiser'}
        </button>
        {!showManual && (
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
          >
            <MapPin className="size-4" aria-hidden="true" /> Choisir une ville
          </button>
        )}
      </div>

      {location && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">
          <span className="flex items-center gap-2">
            <Crosshair className="size-4" aria-hidden="true" />
            {location.source === 'gps' ? 'Position GPS active' : `Point de référence : ${location.label}`}
          </span>
          <button type="button" onClick={clear} className="text-brand-800 hover:text-brand-950" aria-label="Effacer la position">
            <X className="size-4" />
          </button>
        </div>
      )}

      {status === 'error' && errorMessage && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200" role="alert">
          {errorMessage}
        </p>
      )}

      {showManual && (
        <div className={`grid gap-3 ${compact ? '' : 'sm:grid-cols-2'}`}>
          <ZoneSelect
            id="manual-department"
            kind="department"
            label="Ville (département)"
            placeholder="Choisir une ville..."
            value={department?.id ?? null}
            onChange={(zone) => {
              setDepartment(zone ? { id: zone.id, name: zone.name } : null)
              setCommuneId(null)
              if (zone) {
                setManualLocation({ lat: zone.center_lat, lon: zone.center_lon }, zone.name)
                notify(`Recherche centrée sur ${zone.name}.`, 'success')
              }
            }}
          />
          {department && (
            <ZoneSelect
              id="manual-commune"
              kind="commune"
              department={department.name}
              label="Commune (facultatif)"
              placeholder="Toute la ville"
              value={communeId}
              onChange={(zone) => {
                setCommuneId(zone?.id ?? null)
                if (zone) {
                  setManualLocation({ lat: zone.center_lat, lon: zone.center_lon }, `${zone.name} (${department.name})`)
                  notify(`Recherche centrée sur ${zone.name}.`, 'success')
                }
              }}
            />
          )}
        </div>
      )}
    </div>
  )
}
