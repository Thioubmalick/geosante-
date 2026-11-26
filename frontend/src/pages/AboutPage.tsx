import { ExternalLink } from 'lucide-react'
import { Card, PageHeader } from '../components/ui/Card'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'
import { formatDate } from '../services/format'

export default function AboutPage() {
  const stats = useAsync((signal) => api.statistics(signal), [])
  const lastSync = stats.data?.last_sync?.finished_at

  return (
    <div className="max-w-3xl">
      <PageHeader title="Sources" />
      <Card className="space-y-4 p-6 text-sm leading-relaxed text-slate-700">
        <p>
          Les établissements, les limites administratives et le fond de carte viennent d'
          <a className="font-medium text-brand-700 hover:underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
            OpenStreetMap <ExternalLink className="inline size-3" aria-hidden="true" />
          </a>{' '}
          (licence ODbL).
        </p>
        <p>
          Catégories prises en compte : pharmacies, hôpitaux, cliniques et centres médicaux, selon les balises{' '}
          <code>amenity</code> et <code>healthcare</code>.
        </p>
        {lastSync && <p>Dernière mise à jour : {formatDate(lastSync)}.</p>}
        <p>
          Une information manque ou est fausse ? Chaque fiche contient un lien pour la corriger directement dans OpenStreetMap.
        </p>
      </Card>
    </div>
  )
}
