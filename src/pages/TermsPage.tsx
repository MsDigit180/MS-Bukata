import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';

export const TermsPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      <div className="flex items-center gap-3">
        <Link
          to="/"
          className="text-xs text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour à l'accueil
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 space-y-6">
        <div className="space-y-2 border-b border-slate-100 pb-4">
          <div className="inline-flex items-center gap-1.5 text-emerald-700 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4" />
            Conditions Générales d'Utilisation
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Charte et CGU de MS-Bukata
          </h1>
          <p className="text-xs text-slate-500">
            En vigueur à Niamey (République du Niger) pour le projet pilote 2026.
          </p>
        </div>

        <div className="space-y-6 text-sm text-slate-700 leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-slate-900">
              1. Objet du service
            </h2>
            <p>
              MS-Bukata est une plateforme technologique mettant en relation des clients
              particuliers ou professionnels résidant à Niamey avec des prestataires
              indépendants sélectionnés et vérifiés dans trois filières d'activité : les
              services informatiques, l'encadrement scolaire (tutorat) et le dépannage
              électrique.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-slate-900">
              2. Modalités d'intervention et règlement
            </h2>
            <p>
              Le contrat de prestation est directement conclu entre le client et le prestataire
              sélectionné. Le règlement financier s'effectue directement sur le terrain lors de
              l'intervention ou selon les échéances convenues (en espèces ou par Mobile Money
              local : Airtel Money, Flooz, Al Izza, etc.).
            </p>
            <p>
              Le prestataire s'engage à déclarer en toute loyauté le montant réel facturé sur
              son compte MS-Bukata. La plateforme prélève une commission de service (10 % à 12 %
              selon la filière) afin de financer la mise en relation, la vérification et
              l'assistance technique.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-slate-900">
              3. Clause de fidélité et non-contournement (6 mois)
            </h2>
            <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-950 space-y-2 text-xs">
              <div className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                Engagement d'exclusivité relationnelle
              </div>
              <p>
                Tout client ayant sollicité ou découvert un partenaire via la plateforme
                MS-Bukata s'interdit formellement de conclure des prestations directes hors
                plateforme avec ce partenaire pour une durée minimale de six (6) mois suivant la
                dernière intervention. Tout manquement entraînera la suspension définitive du
                compte client et le signalement du prestataire.
              </p>
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-slate-900">
              4. Médiation et litiges
            </h2>
            <p>
              En cas de contestation sur la qualité d'une prestation, le montant réclamé ou un
              retard injustifié, chaque partie dispose de la faculté d'ouvrir un dossier de
              litige via l'assistance MS-Bukata. Notre équipe locale intervient en tiers de
              confiance afin de parvenir à une solution amiable rapide.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-base font-bold text-slate-900">
              5. Protection des données personnelles
            </h2>
            <p>
              Les numéros de téléphone et adresses locales recueillis sont strictement réservés
              aux besoins de l'intervention et des notifications de suivi opérationnel. Aucune
              donnée n'est transmise à des tiers publicitaires.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
