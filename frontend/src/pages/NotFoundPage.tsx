import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <div className="flex flex-col items-center gap-3 py-20 text-center">
      <p className="text-5xl font-bold text-brand-700">404</p>
      <h1 className="text-xl font-semibold text-slate-900">Page introuvable</h1>
      <p className="text-slate-600">L'adresse demandée n'existe pas.</p>
      <Link to="/" className="mt-2 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800">
        Retour à l'accueil
      </Link>
    </div>
  )
}
