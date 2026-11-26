import { Building2, Cross, Hospital, Stethoscope, type LucideIcon } from 'lucide-react'
import type { FacilityType } from '../types/api'

/**
 * Couleurs catégorielles validées (palette de référence, mode clair, toutes paires) :
 * aucune paire sous le seuil de vision normale ; l'écart daltonisme est compensé
 * par un pictogramme distinct par catégorie (jamais la couleur seule).
 */
export interface FacilityTypeMeta {
  label: string
  plural: string
  color: string
  glyph: string // pictogramme du marqueur (encodage secondaire)
  icon: LucideIcon
}

export const FACILITY_TYPES: Record<FacilityType, FacilityTypeMeta> = {
  pharmacy: { label: 'Pharmacie', plural: 'Pharmacies', color: '#008300', glyph: '+', icon: Cross },
  hospital: { label: 'Hôpital', plural: 'Hôpitaux', color: '#e34948', glyph: 'H', icon: Hospital },
  clinic: { label: 'Clinique', plural: 'Cliniques', color: '#2a78d6', glyph: 'C', icon: Building2 },
  medical_centre: { label: 'Centre médical', plural: 'Centres médicaux', color: '#eda100', glyph: 'M', icon: Stethoscope },
}

export const FACILITY_TYPE_ORDER: FacilityType[] = ['pharmacy', 'hospital', 'clinic', 'medical_centre']

/** Rampe séquentielle bleue (une seule teinte, du clair au foncé). */
export const SEQUENTIAL_BLUE = ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf', '#184f95', '#0d366b']
