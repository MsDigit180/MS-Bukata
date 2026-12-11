import { normalizeNigerPhone } from '../services/firebaseClient';
import { ServiceRequest } from '../types/models';

export function buildWhatsAppUrl(phone: string, message: string): string {
  const cleanPhone = normalizeNigerPhone(phone);
  const encodedText = encodeURIComponent(message);
  return `https://wa.me/${cleanPhone}?text=${encodedText}`;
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
  adminPhone = '22790000000'
): string {
  const msg = [
    `Bonjour MS-Bukata Admin,`,
    `Ici le partenaire "${partnerBusinessName}".`,
    `Je confirme le règlement de mes commissions d'un montant de ${unpaidTotalFcfa.toLocaleString('fr-FR')} FCFA (Nita / Amana / Espèces).`,
    `Merci de valider le statut "Réglé" sur la plateforme.`,
  ].join('\n');
  return buildWhatsAppUrl(adminPhone, msg);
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
  customNote?: string
): string {
  return buildWhatsAppUrl(
    req.partnerPhone,
    getAdminToPartnerNewRequestAlertText(req, serviceTitle, customNote)
  );
}

export function getAdminToUserPasswordResetWhatsAppUrl(
  phone: string,
  fullName: string,
  resetEmail: string
): string {
  const msg = [
    `Bonjour ${fullName},`,
    `[Sécurité MS-Bukata] Un lien de réinitialisation de mot de passe vient d'être envoyé par l'administration à votre adresse : ${resetEmail}.`,
    `Merci de consulter votre boîte de réception (ainsi que le dossier Spams/Courriers indésirables) pour définir votre nouveau mot de passe.`,
  ].join('\n');
  return buildWhatsAppUrl(phone, msg);
}


