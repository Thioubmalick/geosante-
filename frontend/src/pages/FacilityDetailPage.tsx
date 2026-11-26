import { ArrowLeft, Clock, ExternalLink, Globe, MapPin, Pencil, Phone, User } from 'lucide-react'
import type { ReactNode } from 'react'
import { Marker } from 'react-leaflet'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { FacilityActions } from '../components/facility/FacilityActions'
import { FacilityTypeBadge } from '../components/facility/FacilityTypeBadge'
import { BaseMap } from '../components/map/BaseMap'
import { facilityIcon } from '../components/map/icons'
import { UserLocationLayer } from '../components/map/MapControllers'
import { Card } from '../components/ui/Card'
import { ErrorState, LoadingState } from '../components/ui/States'
import { useAsync } from '../hooks/useAsync'
import { useUserLocation } from '../hooks/UserLocationContext'
import { api } from '../services/api'
import { displayName, formatDate, formatDistance } from '../services/format'
import { haversineKm } from '../services/geo'

const TAG_LABELS: Record<string, string> = {
  'healthcare:speciality': 'Spécialité',
  emergency: 'Urgences',
  dispensing: 'Délivrance de médicaments',
  wheelchair: 'Accès fauteuil roulant',
  beds: 'Lits',
  'operator:type': 'Type de gestionnaire',
  drive_through: 'Service au volant',
  check_date: 'Dernière vérification OSM',
  description: 'Description',
}
const VALUE_LABELS: Record<string, string> = { yes: 'Oui', no: 'Non', limited: 'Partiel', public: 'Public', private: 'Privé', government: 'Public' }

function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 py-3">
      <span className="mt-0.5 text-slate-400">{icon}</span>
      <div className="min-w-0">
        <dt className="text-xs font-medium text-slate-500">{label}</dt>
        <dd className="mt-0.5 text-sm break-words text-slate-900">{children}</dd>
      </div>
    </div>
  )
}

const missing = <span className="text-slate-400">Non renseigné</span>

export default function FacilityDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const facilityId = Number(id)
  const valid = Number.isInteger(facilityId) && facilityId > 0
  const { location } = useUserLocation()
  const { data, loading, error, reload } = useAsync(valid ? (signal) => api.facility(facilityId, signal) : null, [facilityId])

  if (!valid) return <ErrorState error={new Error("Identifiant d'établissement invalide.")} />
  if (loading) return <LoadingState label="Chargement de la fiche..." />
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data) return null

  const point = { lat: data.latitude, lon: data.longitude }
  const distance = location ? haversineKm(location, point) : null

  return (
    <div className="space-y-6">
      <button type="button" onClick={() => navigate(-1)} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="size-4" aria-hidden="true" /> Retour
      </button>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <FacilityTypeBadge type={data.facility_type} />
          <h1 className={`mt-2 text-2xl font-bold sm:text-3xl ${data.name ? 'text-slate-900' : 'text-slate-500 italic'}`}>{displayName(data)}</h1>
          <p className="mt-1 text-slate-600">{[data.commune, data.city, data.region && `Région de ${data.region}`].filter(Boolean).join(', ')}</p>
          {!data.is_active && (
            <p className="mt-2 inline-block rounded-lg bg-red-50 px-2 py-1 text-sm text-red-700 ring-1 ring-red-200">
              Cet établissement n'apparaît plus dans OpenStreetMap depuis la dernière mise à jour.
            </p>
          )}
        </div>
        {distance !== null && (
          <div className="rounded-xl bg-brand-50 px-4 py-2 text-right">
            <p className="text-xs text-brand-800">À vol d'oiseau de {location?.source === 'gps' ? 'votre position' : location?.label}</p>
            <p className="text-xl font-bold text-brand-900 tabular-nums">{formatDistance(distance)}</p>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card className="p-5">
          <dl className="divide-y divide-slate-100">
            <Row icon={<MapPin className="size-4" />} label="Adresse">{data.address ?? missing}</Row>
            <Row icon={<Phone className="size-4" />} label="Téléphone">
              {data.phone ? <a className="text-brand-700 hover:underline" href={`tel:${data.phone.split('/')[0].replace(/\s+/g, '')}`}>{data.phone}</a> : missing}
            </Row>
            <Row icon={<Globe className="size-4" />} label="Site web">
              {data.website ? (
                <a className="text-brand-700 hover:underline" href={data.website} target="_blank" rel="noopener noreferrer nofollow">{data.website}</a>
              ) : missing}
            </Row>
            <Row icon={<Clock className="size-4" />} label="Horaires (format OSM)">
              {data.opening_hours ? <span className="font-mono text-xs">{data.opening_hours}</span> : missing}
            </Row>
            <Row icon={<User className="size-4" />} label="Gestionnaire">{data.operator ?? missing}</Row>
            {Object.entries(data.extra_tags).map(([key, value]) => (
              <Row key={key} icon={<span className="block size-4" />} label={TAG_LABELS[key] ?? key}>
                {VALUE_LABELS[value] ?? value}
              </Row>
            ))}
          </dl>
          <div className="mt-4">
            <FacilityActions facility={data} showDetailLink={false} />
          </div>
        </Card>

        <div className="space-y-3">
          <Card className="h-80 overflow-hidden lg:h-96">
            <BaseMap center={[data.latitude, data.longitude]} zoom={16} className="h-full w-full">
              <Marker position={[data.latitude, data.longitude]} icon={facilityIcon(data.facility_type, true)} />
              {location && <UserLocationLayer location={location} />}
            </BaseMap>
          </Card>
          <p className="text-xs text-slate-500">
            Coordonnées : {data.latitude.toFixed(6)}, {data.longitude.toFixed(6)}
            
          </p>
        </div>
      </div>

      <Card className="p-5 text-sm text-slate-600">
        <h2 className="mb-2 font-semibold text-slate-900">Source</h2>
        <ul className="space-y-1">
          <li>Source : {data.source}</li>
                    <li>Mis à jour le {formatDate(data.updated_at)}</li>
        </ul>
        <div className="mt-3 flex flex-wrap gap-3">
          <a href={data.osm_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
            Voir sur OpenStreetMap <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
          <a
            href={`https://www.openstreetmap.org/edit?${data.osm_type}=${data.osm_id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"
          >
            <Pencil className="size-3.5" aria-hidden="true" /> Corriger ou compléter dans OSM
          </a>
          <Link to={`/carte?focus=${data.id}`} className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
            <MapPin className="size-3.5" aria-hidden="true" /> Ouvrir dans la carte principale
          </Link>
        </div>
      </Card>

    </div>
  )
}
