import {
  LEGACY_PLACEHOLDER_PHONES,
  formatNigerPhoneDisplay,
  isRealNigerPhone,
  normalizeNigerPhone,
} from '../services/firebaseClient';
import { ServiceRequest } from '../types/models';

export function validateAdminWhatsApp(rawValue?: string | null): string | null {
  const raw = (rawValue ?? '').trim();
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  const normalized =
    digits.startsWith('00227') && digits.length === 13 ? digits.slice(2) : digits;
  if (!/^227\d{8}$/.test(normalized)) {
    return null;
  }
  if ((LEGACY_PLACEHOLDER_PHONES as readonly string[]).includes(normalized)) {
    return null;
  }
  return normalized;
}

export function getConfiguredAdminWhatsApp(): string | null {
  return validateAdminWhatsApp(
    import.meta.env.VITE_PLATFORM_ADMIN_WHATSAPP as string | undefined
  );
}

export function getAdminWhatsAppDisplay(): string | null {
  const phone = getConfiguredAdminWhatsApp();
  return phone ? formatNigerPhoneDisplay(phone) : null;
}

export function getPlatformAddress(): string | null {
  const raw = (import.meta.env.VITE_PLATFORM_ADDRESS as string | undefined) || '';
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const cleanPhone = normalizeNigerPhone(phone);
  const encodedText = encodeURIComponent(message);
  return `https://wa.me/${cleanPhone}?text=${encodedText}`;
}

export function buildAdminWhatsAppUrl(message: string): string | null {
  const adminPhone = getConfiguredAdminWhatsApp();
  if (!adminPhone) return null;
  return buildWhatsAppUrl(adminPhone, message);
}

export function canClientContactPartner(req: ServiceRequest): boolean {
  if (!['acceptee', 'en_cours', 'terminee'].includes(req.status)) {
    return false;
  }
  return isRealNigerPhone(req.partnerPhone, 'partner');
}

export function getClientToPartnerWhatsAppUrl(req: ServiceRequest): string {
  const msg = [
    `Bonjour ${req.partnerBusinessName},`,
    `Je vous contacte via la plateforme MS-Bukata (Réf: #${req.id}).`,
    `Quartier : ${req.niameyZone} · Urgence : ${req.urgency.toUpperCase()}.`,
    `Besoin : "${req.description}"`,
    `Merci de confirmer votre prise en charge sur MS-Bukata.`,
  ].join('\n');
  return buildWhatsAppUrl(req.partnerPhone, msg);
}

export function getPartnerToClientWhatsAppUrl(req: ServiceRequest): string {
  const msg = [
    `Bonjour ${req.clientName},`,
    `Ici ${req.partnerName} (${req.partnerBusinessName}), partenaire vérifié MS-Bukata.`,
    `Concernant votre demande #${req.id} (${req.niameyZone}) :`,
    req.status === 'acceptee'
      ? `Votre demande est ACCEPTÉE. Je vous contacte pour convenir de l'heure exacte de passage.`
      : req.status === 'en_cours'
      ? `Notre intervention est en cours de suivi sur MS-Bukata.`
      : `Votre prestation est clôturée à ${req.declaredAmount?.toLocaleString('fr-FR')} FCFA. Merci de laisser votre évaluation sur MS-Bukata !`,
  ].join('\n');
  return buildWhatsAppUrl(req.clientPhone, msg);
}

export function getPartnerToAdminSettlementWhatsAppUrl(
  partnerBusinessName: string,
  unpaidTotalFcfa: number,
  adminPhone?: string
): string | null {
  const targetPhone = validateAdminWhatsApp(adminPhone) ?? getConfiguredAdminWhatsApp();
  if (!targetPhone) return null;
  const msg = [
    `Bonjour MS-Bukata Admin,`,
    `Ici le partenaire "${partnerBusinessName}".`,
    `Je confirme le règlement de mes commissions d'un montant de ${unpaidTotalFcfa.toLocaleString('fr-FR')} FCFA (Nita / Amana / Espèces).`,
    `Merci de valider le statut "Réglé" sur la plateforme.`,
  ].join('\n');
  return buildWhatsAppUrl(targetPhone, msg);
}

export function getAdminToPartnerReminderWhatsAppUrl(
  partnerPhone: string,
  partnerBusinessName: string,
  reason: 'overdue_48h' | 'commission_due',
  amountOrRef: string
): string {
  const msg =
    reason === 'overdue_48h'
      ? [
          `Bonjour ${partnerBusinessName},`,
          `[ALERTE MS-Bukata] La demande ${amountOrRef} est en cours depuis plus de 48 heures sans déclaration du montant réel.`,
          `Merci de clôturer la fiche aujourd'hui afin d'éviter une suspension de compte.`,
        ].join('\n')
      : [
          `Bonjour ${partnerBusinessName},`,
          `[Règlement Commission MS-Bukata] Le solde de vos commissions s'élève à ${amountOrRef} FCFA.`,
          `Merci d'effectuer le règlement convenu.`,
        ].join('\n');
  return buildWhatsAppUrl(partnerPhone, msg);
}

export function getAdminToPartnerNewRequestAlertText(
  req: ServiceRequest,
  serviceTitle?: string,
  customNote?: string
): string {
  const lines = [
    `Bonjour ${req.partnerBusinessName},`,
    `[ALERTE ADMINISTRATION MS-Bukata] Nouvelle demande #${req.id}`,
    `Service : ${serviceTitle || req.verticalId}`,
    `Client : ${req.clientName} (+${req.clientPhone})`,
    `Zone Niamey : ${req.niameyZone} · Urgence : ${req.urgency.toUpperCase()}`,
    `Besoin : "${req.description.slice(0, 180)}"`,
  ];
  if (customNote && customNote.trim()) {
    lines.push(`Message Admin : ${customNote.trim()}`);
  }
  lines.push(
    `Merci de vous connecter à votre espace partenaire MS-Bukata pour confirmer la prise en charge.`
  );
  return lines.join('\n');
}

export function getAdminToPartnerNewRequestAlertWhatsAppUrl(
  req: ServiceRequest,
  serviceTitle?: string,
  customNote?: string,
  fallbackPartnerPhone?: string | null
): string | null {
  const candidatePhone = isRealNigerPhone(req.partnerPhone, 'partner')
    ? req.partnerPhone
    : fallbackPartnerPhone && isRealNigerPhone(fallbackPartnerPhone, 'partner')
    ? fallbackPartnerPhone
    : '';
  if (!candidatePhone) {
    return null;
  }
  return buildWhatsAppUrl(
    candidatePhone,
    getAdminToPartnerNewRequestAlertText(req, serviceTitle, customNote)
  );
}
