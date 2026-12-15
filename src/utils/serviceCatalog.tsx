import React from 'react';
import {
  BookOpen,
  Briefcase,
  Camera,
  Car,
  Droplets,
  GraduationCap,
  Hammer,
  HeartHandshake,
  Laptop,
  Paintbrush,
  Palette,
  Scissors,
  Smartphone,
  Sparkles,
  Trees,
  Truck,
  Utensils,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';
import { MobileCategoryId } from '../data/mobileCatalog';
import { ServiceCategory, ServiceCategoryMeta, ServiceVertical } from '../types/models';

export interface ServiceCategoryGroup {
  category: ServiceCategoryMeta;
  services: ServiceVertical[];
}

export function mapFirestoreCategoryToVisualId(categoryId?: string): MobileCategoryId {
  switch (categoryId) {
    case 'tech_digital':
    case 'administratif_freelance':
      return 'administratif_freelance';
    case 'home_building':
    case 'bricolage':
      return 'bricolage';
    case 'electricite':
      return 'electricite';
    case 'btp':
      return 'btp';
    case 'education_training':
    case 'academique':
      return 'academique';
    case 'home_daily':
    case 'menage_entretien':
      return 'menage_entretien';
    case 'auto_logistics':
    case 'transport_logistique':
      return 'transport_logistique';
    case 'events_wellness':
    case 'entretien_corporel':
      return 'entretien_corporel';
    default:
      return 'bricolage';
  }
}

/**
 * Construit la liste ordonnée des catégories disponibles uniquement à partir des catégories Firestore
 * (`serviceCategories`) et des prestations enregistrées dans Firestore (`services`).
 */
export function buildServiceCategoriesList(
  services: ServiceVertical[],
  firestoreCategories?: ServiceCategory[]
): ServiceCategoryMeta[] {
  const inactiveIds = new Set(
    (firestoreCategories || []).filter((c) => c.isActive === false).map((c) => c.id)
  );
  const sourceCategories = firestoreCategories
    ? [...firestoreCategories].filter((c) => c.isActive !== false).sort((a, b) => a.order - b.order)
    : [];

  const map = new Map<string, ServiceCategoryMeta>();
  for (const cat of sourceCategories) {
    map.set(cat.id, {
      id: cat.id,
      label: cat.label,
      description: cat.description,
    });
  }
  for (const srv of services) {
    const catId = srv.categoryId || 'autres';
    if (inactiveIds.has(catId)) continue;
    const catLabel = srv.categoryLabel || 'Autres prestations';
    if (!map.has(catId)) {
      map.set(catId, {
        id: catId,
        label: catLabel,
        description: `Prestations classées dans ${catLabel}.`,
      });
    }
  }
  return Array.from(map.values());
}

/**
 * Regroupe un ensemble de prestations par catégorie en respectant l'ordre Firestore.
 */
export function groupServicesByCategory(
  services: ServiceVertical[],
  firestoreCategories?: ServiceCategory[]
): ServiceCategoryGroup[] {
  const categories = buildServiceCategoriesList(services, firestoreCategories);
  const groups: ServiceCategoryGroup[] = [];

  for (const category of categories) {
    const matching = services
      .filter((s) => (s.categoryId || 'autres') === category.id)
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    if (matching.length > 0) {
      groups.push({ category, services: matching });
    }
  }
  return groups;
}

export function getServiceIcon(
  serviceId: string,
  categoryId?: string,
  className = 'w-5 h-5'
): React.ReactNode {
  switch (serviceId) {
    case 'it_services':
      return <Laptop className={`${className} text-blue-600`} />;
    case 'phone_repair':
      return <Smartphone className={`${className} text-blue-600`} />;
    case 'cctv_security':
      return <Camera className={`${className} text-slate-700`} />;
    case 'web_design':
      return <Palette className={`${className} text-indigo-600`} />;
    case 'electrical':
      return <Zap className={`${className} text-amber-600`} />;
    case 'plumbing':
      return <Droplets className={`${className} text-sky-600`} />;
    case 'ac_cooling':
      return <Wind className={`${className} text-cyan-600`} />;
    case 'carpentry_welding':
      return <Hammer className={`${className} text-amber-700`} />;
    case 'painting_masonry':
      return <Paintbrush className={`${className} text-orange-600`} />;
    case 'tutoring':
      return <BookOpen className={`${className} text-emerald-700`} />;
    case 'pro_training':
      return <GraduationCap className={`${className} text-emerald-700`} />;
    case 'cleaning_hygiene':
      return <Sparkles className={`${className} text-teal-600`} />;
    case 'gardening_outdoor':
      return <Trees className={`${className} text-emerald-600`} />;
    case 'tailoring_laundry':
      return <Scissors className={`${className} text-rose-600`} />;
    case 'auto_mechanics':
      return <Car className={`${className} text-slate-700`} />;
    case 'moving_delivery':
      return <Truck className={`${className} text-amber-700`} />;
    case 'catering_events':
      return <Utensils className={`${className} text-rose-600`} />;
    case 'beauty_wellness':
      return <HeartHandshake className={`${className} text-pink-600`} />;
    default:
      break;
  }

  switch (categoryId) {
    case 'tech_digital':
      return <Laptop className={`${className} text-blue-600`} />;
    case 'home_building':
      return <Wrench className={`${className} text-amber-600`} />;
    case 'education_training':
      return <BookOpen className={`${className} text-emerald-700`} />;
    case 'home_daily':
      return <Sparkles className={`${className} text-teal-600`} />;
    case 'auto_logistics':
      return <Truck className={`${className} text-slate-700`} />;
    case 'events_wellness':
      return <Utensils className={`${className} text-rose-600`} />;
    default:
      return <Briefcase className={`${className} text-slate-700`} />;
  }
}
