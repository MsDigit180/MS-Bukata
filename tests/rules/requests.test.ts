import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { createRulesTestEnv, getContexts, seedBaseData } from './setup';
import { NOW, PARTNER_ACTIVE_IT, REQ_PENDING } from './fixtures';

let testEnv: RulesTestEnvironment;

function makeNewRequest(id: string, overrides: Record<string, unknown> = {}) {
  return {
    ...REQ_PENDING,
    id,
    partnerPhone: 'non_renseigne',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('Firestore Rules — requests, reviews, disputes', () => {
  beforeAll(async () => {
    testEnv = await createRulesTestEnv();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await seedBaseData(testEnv);
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  describe('requests', () => {
    it('refuse get et list à un visiteur et get à un client tiers', async () => {
      const { unauth, client2 } = getContexts(testEnv);
      await assertFails(getDoc(doc(unauth, 'requests', 'reqPending')));
      await assertFails(getDocs(collection(unauth, 'requests')));
      await assertFails(getDoc(doc(client2, 'requests', 'reqPending')));
    });

    it('autorise get et list filtré pour le client propriétaire et le partenaire assigné', async () => {
      const { client1, partnerActiveIt } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(client1, 'requests', 'reqPending')));
      await assertSucceeds(
        getDocs(query(collection(client1, 'requests'), where('clientId', '==', 'client1')))
      );
      await assertSucceeds(getDoc(doc(partnerActiveIt, 'requests', 'reqPending')));
      await assertSucceeds(
        getDocs(
          query(collection(partnerActiveIt, 'requests'), where('partnerId', '==', 'partnerActiveIt'))
        )
      );
    });

    it('[Non-régression ÉTAPE D] avec partners verrouillé, le client crée une demande (exists) et le partenaire actif l’accepte (get)', async () => {
      const { client1, partnerActiveIt } = getContexts(testEnv);
      await assertSucceeds(setDoc(doc(client1, 'requests', 'reqRegress'), makeNewRequest('reqRegress')));
      await assertSucceeds(
        updateDoc(doc(partnerActiveIt, 'requests', 'reqRegress'), {
          status: 'acceptee',
          partnerPhone: PARTNER_ACTIVE_IT.phone,
          acceptedAt: NOW,
          updatedAt: NOW,
        })
      );
    });

    it('[S4] refuse un ID invalide (>128 caractères ou avec espace/slash)', async () => {
      const { client1 } = getContexts(testEnv);
      const longId = 'r'.repeat(129);
      await assertFails(setDoc(doc(client1, 'requests', longId), makeNewRequest(longId)));
      await assertFails(
        setDoc(doc(client1, 'requests', 'bad id'), makeNewRequest('bad id'))
      );
    });

    it('refuse la création avec partnerId inexistant, status acceptee ou commissionPaid true', async () => {
      const { client1 } = getContexts(testEnv);
      await assertFails(
        setDoc(
          doc(client1, 'requests', 'reqBadPartner'),
          makeNewRequest('reqBadPartner', { partnerId: 'doesNotExist' })
        )
      );
      await assertFails(
        setDoc(
          doc(client1, 'requests', 'reqBadStatus'),
          makeNewRequest('reqBadStatus', { status: 'acceptee' })
        )
      );
      await assertFails(
        setDoc(
          doc(client1, 'requests', 'reqBadPaid'),
          makeNewRequest('reqBadPaid', { commissionPaid: true })
        )
      );
    });

    it('autorise le client à annuler une demande en_attente et à marquer hasReview sur terminee', async () => {
      const { client1 } = getContexts(testEnv);
      await assertSucceeds(
        updateDoc(doc(client1, 'requests', 'reqPending'), {
          status: 'annulee',
          updatedAt: NOW,
        })
      );
      await assertSucceeds(
        updateDoc(doc(client1, 'requests', 'reqDone'), {
          hasReview: true,
          updatedAt: NOW,
        })
      );
    });

    it('[S3] refuse champs fantômes ou modification financière par le client', async () => {
      const { client1 } = getContexts(testEnv);
      await assertFails(
        updateDoc(doc(client1, 'requests', 'reqPending'), {
          status: 'annulee',
          commissionPaid: true,
          isVerified: true,
          updatedAt: NOW,
        })
      );
      await assertFails(
        updateDoc(doc(client1, 'requests', 'reqInProgressIt'), {
          declaredAmount: 1000,
          updatedAt: NOW,
        })
      );
      await assertFails(
        updateDoc(doc(client1, 'requests', 'reqInProgressIt'), {
          commissionRate: 0,
          updatedAt: NOW,
        })
      );
      await assertFails(
        updateDoc(doc(client1, 'requests', 'reqInProgressIt'), {
          commissionAmount: 0,
          updatedAt: NOW,
        })
      );
      await assertFails(
        updateDoc(doc(client1, 'requests', 'reqDone'), {
          commissionPaid: true,
          updatedAt: NOW,
        })
      );
    });

    it('acceptation : autorise partnerPhone correct, refuse faux numéro', async () => {
      const { partnerActiveIt } = getContexts(testEnv);
      await assertFails(
        updateDoc(doc(partnerActiveIt, 'requests', 'reqPending'), {
          status: 'acceptee',
          partnerPhone: '22799999999',
          acceptedAt: NOW,
          updatedAt: NOW,
        })
      );
      await assertSucceeds(
        updateDoc(doc(partnerActiveIt, 'requests', 'reqPending'), {
          status: 'acceptee',
          partnerPhone: PARTNER_ACTIVE_IT.phone,
          acceptedAt: NOW,
          updatedAt: NOW,
        })
      );
    });

    it('refuse la modification de partnerPhone lors d’un refus ou d’un démarrage, et autorise le démarrage propre', async () => {
      const { partnerActiveIt } = getContexts(testEnv);
      await assertFails(
        updateDoc(doc(partnerActiveIt, 'requests', 'reqPending'), {
          status: 'refusee',
          partnerPhone: '22799999999',
          updatedAt: NOW,
        })
      );
      await assertFails(
        updateDoc(doc(partnerActiveIt, 'requests', 'reqAccepted'), {
          status: 'en_cours',
          partnerPhone: '22799999999',
          startedAt: NOW,
          updatedAt: NOW,
        })
      );
      await assertSucceeds(
        updateDoc(doc(partnerActiveIt, 'requests', 'reqAccepted'), {
          status: 'en_cours',
          startedAt: NOW,
          updatedAt: NOW,
        })
      );
    });

    it('refuse à partnerOther de modifier une demande appartenant à un autre partenaire (toutes transitions)', async () => {
      const { partnerOther } = getContexts(testEnv);
      await assertFails(
        updateDoc(doc(partnerOther, 'requests', 'reqPending'), {
          status: 'acceptee',
          partnerPhone: '22796002003',
          acceptedAt: NOW,
          updatedAt: NOW,
        })
      );
      await assertFails(
        updateDoc(doc(partnerOther, 'requests', 'reqPending'), {
          status: 'refusee',
          updatedAt: NOW,
        })
      );
      await assertFails(
        updateDoc(doc(partnerOther, 'requests', 'reqAccepted'), {
          status: 'en_cours',
          startedAt: NOW,
          updatedAt: NOW,
        })
      );
      await assertFails(
        updateDoc(doc(partnerOther, 'requests', 'reqInProgressIt'), {
          status: 'terminee',
          declaredAmount: 25000,
          commissionRate: 12,
          commissionAmount: 3000,
          commissionPaid: false,
          completedAt: NOW,
          updatedAt: NOW,
        })
      );
      await assertFails(
        updateDoc(doc(partnerOther, 'requests', 'reqDone'), {
          commissionPaid: true,
          commissionPaidAt: NOW,
          updatedAt: NOW,
        })
      );
    });

    it('clôture : autorise taux et montant corrects (it_services 12 % et electrical custom 15 %)', async () => {
      const { partnerActiveIt, partnerElec } = getContexts(testEnv);
      await assertSucceeds(
        updateDoc(doc(partnerActiveIt, 'requests', 'reqInProgressIt'), {
          status: 'terminee',
          declaredAmount: 25000,
          commissionRate: 12,
          commissionAmount: 3000,
          commissionPaid: false,
          completedAt: NOW,
          updatedAt: NOW,
        })
      );
      await assertSucceeds(
        updateDoc(doc(partnerElec, 'requests', 'reqInProgressElec'), {
          status: 'terminee',
          declaredAmount: 40000,
          commissionRate: 15,
          commissionAmount: 6000,
          commissionPaid: false,
          completedAt: NOW,
          updatedAt: NOW,
        })
      );
    });

    it('[S6] clôture : refuse taux 0 %, taux incohérent, montant commission faux ou commissionPaid true', async () => {
      const { partnerActiveIt } = getContexts(testEnv);
      await assertFails(
        updateDoc(doc(partnerActiveIt, 'requests', 'reqInProgressIt'), {
          status: 'terminee',
          declaredAmount: 25000,
          commissionRate: 0,
          commissionAmount: 0,
          commissionPaid: false,
          completedAt: NOW,
          updatedAt: NOW,
        })
      );
      await assertFails(
        updateDoc(doc(partnerActiveIt, 'requests', 'reqInProgressIt'), {
          status: 'terminee',
          declaredAmount: 25000,
          commissionRate: 12,
          commissionAmount: 500,
          commissionPaid: false,
          completedAt: NOW,
          updatedAt: NOW,
        })
      );
      await assertFails(
        updateDoc(doc(partnerActiveIt, 'requests', 'reqInProgressIt'), {
          status: 'terminee',
          declaredAmount: 25000,
          commissionRate: 12,
          commissionAmount: 3000,
          commissionPaid: true,
          completedAt: NOW,
          updatedAt: NOW,
        })
      );
    });

    it('clôture : refuse declaredAmount hors bornes (< 500 ou > 10 000 000)', async () => {
      const { partnerActiveIt } = getContexts(testEnv);
      await assertFails(
        updateDoc(doc(partnerActiveIt, 'requests', 'reqInProgressIt'), {
          status: 'terminee',
          declaredAmount: 400,
          commissionRate: 12,
          commissionAmount: 48,
          commissionPaid: false,
          completedAt: NOW,
          updatedAt: NOW,
        })
      );
      await assertFails(
        updateDoc(doc(partnerActiveIt, 'requests', 'reqInProgressIt'), {
          status: 'terminee',
          declaredAmount: 10000001,
          commissionRate: 12,
          commissionAmount: 1200000,
          commissionPaid: false,
          completedAt: NOW,
          updatedAt: NOW,
        })
      );
    });

    it('clôture : refuse un partenaire suspendu ou en_validation', async () => {
      const { partnerSuspended, partnerEnValidation } = getContexts(testEnv);
      await assertFails(
        updateDoc(doc(partnerSuspended, 'requests', 'reqInProgressSuspended'), {
          status: 'terminee',
          declaredAmount: 25000,
          commissionRate: 12,
          commissionAmount: 3000,
          commissionPaid: false,
          completedAt: NOW,
          updatedAt: NOW,
        })
      );
      await assertFails(
        updateDoc(doc(partnerEnValidation, 'requests', 'reqInProgressEnValidation'), {
          status: 'terminee',
          declaredAmount: 25000,
          commissionRate: 12,
          commissionAmount: 3000,
          commissionPaid: false,
          completedAt: NOW,
          updatedAt: NOW,
        })
      );
    });

    it('[S7] refuse toute mutation depuis un état terminal (annulee -> terminee)', async () => {
      const { partnerActiveIt } = getContexts(testEnv);
      await assertFails(
        updateDoc(doc(partnerActiveIt, 'requests', 'reqCancelled'), {
          status: 'terminee',
          declaredAmount: 25000,
          commissionRate: 12,
          commissionAmount: 3000,
          commissionPaid: false,
          completedAt: NOW,
          updatedAt: NOW,
        })
      );
    });

    it('autorise le partenaire à confirmer le règlement de la commission sur une demande terminée', async () => {
      const { partnerActiveIt } = getContexts(testEnv);
      await assertSucceeds(
        updateDoc(doc(partnerActiveIt, 'requests', 'reqDone'), {
          commissionPaid: true,
          commissionPaidAt: NOW,
          updatedAt: NOW,
        })
      );
    });

    it('refuse delete au client/partenaire et autorise update/delete à l’admin', async () => {
      const { client1, partnerActiveIt, admin } = getContexts(testEnv);
      await assertFails(deleteDoc(doc(client1, 'requests', 'reqPending')));
      await assertFails(deleteDoc(doc(partnerActiveIt, 'requests', 'reqPending')));
      await assertSucceeds(
        updateDoc(doc(admin, 'requests', 'reqPending'), {
          status: 'annulee',
          updatedAt: NOW,
        })
      );
      await assertSucceeds(deleteDoc(doc(admin, 'requests', 'reqPending')));
    });
  });

  describe('reviews', () => {
    it('autorise get et list publics', async () => {
      const { unauth } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(unauth, 'reviews', 'reqDone')));
      await assertSucceeds(getDocs(collection(unauth, 'reviews')));
    });

    it('autorise le client à créer un avis sur une demande terminée lui appartenant', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await deleteDoc(doc(ctx.firestore(), 'reviews', 'reqDone'));
      });
      const { client1 } = getContexts(testEnv);
      await assertSucceeds(
        setDoc(doc(client1, 'reviews', 'reqDone'), {
          id: 'reqDone',
          requestId: 'reqDone',
          clientId: 'client1',
          clientName: 'Amadou D.',
          partnerId: 'partnerActiveIt',
          verticalId: 'it_services',
          rating: 5,
          comment: 'Excellent travail.',
          createdAt: NOW,
        })
      );
    });

    it('[S8] refuse un avis sur une demande inexistante, non terminée ou appartenant à un tiers', async () => {
      const { client1, client2 } = getContexts(testEnv);
      await assertFails(
        setDoc(doc(client1, 'reviews', 'nonexistentReq'), {
          id: 'nonexistentReq',
          requestId: 'nonexistentReq',
          clientId: 'client1',
          clientName: 'Amadou D.',
          partnerId: 'partnerActiveIt',
          verticalId: 'it_services',
          rating: 5,
          comment: 'Faux avis.',
          createdAt: NOW,
        })
      );
      await assertFails(
        setDoc(doc(client1, 'reviews', 'reqPending'), {
          id: 'reqPending',
          requestId: 'reqPending',
          clientId: 'client1',
          clientName: 'Amadou D.',
          partnerId: 'partnerActiveIt',
          verticalId: 'it_services',
          rating: 5,
          comment: 'Demande pas finie.',
          createdAt: NOW,
        })
      );
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await deleteDoc(doc(ctx.firestore(), 'reviews', 'reqDone'));
      });
      await assertFails(
        setDoc(doc(client2, 'reviews', 'reqDone'), {
          id: 'reqDone',
          requestId: 'reqDone',
          clientId: 'client2',
          clientName: 'Fatouma M.',
          partnerId: 'partnerActiveIt',
          verticalId: 'it_services',
          rating: 1,
          comment: 'Avis tiers.',
          createdAt: NOW,
        })
      );
    });

    it('autorise la mise à jour rating/comment entier, refuse note décimale ou changement clientName', async () => {
      const { client1 } = getContexts(testEnv);
      await assertSucceeds(
        updateDoc(doc(client1, 'reviews', 'reqDone'), {
          rating: 4,
          comment: 'Très bien.',
        })
      );
      await assertFails(
        updateDoc(doc(client1, 'reviews', 'reqDone'), {
          rating: 4.5,
        })
      );
      await assertFails(
        updateDoc(doc(client1, 'reviews', 'reqDone'), {
          clientName: 'Autre Nom',
        })
      );
    });

    it('refuse delete au client et autorise delete à l’admin', async () => {
      const { client1, admin } = getContexts(testEnv);
      await assertFails(deleteDoc(doc(client1, 'reviews', 'reqDone')));
      await assertSucceeds(deleteDoc(doc(admin, 'reviews', 'reqDone')));
    });
  });

  describe('disputes', () => {
    it('autorise get aux parties et à l’admin, refuse à un tiers', async () => {
      const { client1, client2, partnerActiveIt, admin } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(client1, 'disputes', 'disp1')));
      await assertSucceeds(getDoc(doc(partnerActiveIt, 'disputes', 'disp1')));
      await assertSucceeds(getDoc(doc(admin, 'disputes', 'disp1')));
      await assertFails(getDoc(doc(client2, 'disputes', 'disp1')));
    });

    it('autorise l’ouverture d’un litige par une partie légitime et refuse clientId ou partnerId faux', async () => {
      const { client1, client2 } = getContexts(testEnv);
      await assertSucceeds(
        setDoc(doc(client1, 'disputes', 'dispValid'), {
          id: 'dispValid',
          requestId: 'reqInProgressIt',
          clientId: 'client1',
          clientName: 'Amadou Diallo',
          partnerId: 'partnerActiveIt',
          partnerName: 'Sahel Tech Niamey',
          openedByUid: 'client1',
          openedByRole: 'client',
          reason: 'Problème de qualité constaté.',
          status: 'ouvert',
          createdAt: NOW,
        })
      );

      await assertFails(
        setDoc(doc(client2, 'disputes', 'dispBadClient'), {
          id: 'dispBadClient',
          requestId: 'reqInProgressIt',
          clientId: 'client2',
          clientName: 'Fatouma Moussa',
          partnerId: 'partnerActiveIt',
          partnerName: 'Sahel Tech Niamey',
          openedByUid: 'client2',
          openedByRole: 'client',
          reason: 'Faux clientId sur demande tierce.',
          status: 'ouvert',
          createdAt: NOW,
        })
      );

      await assertFails(
        setDoc(doc(client1, 'disputes', 'dispBadPartner'), {
          id: 'dispBadPartner',
          requestId: 'reqInProgressIt',
          clientId: 'client1',
          clientName: 'Amadou Diallo',
          partnerId: 'partnerOther',
          partnerName: 'Info Express Niger',
          openedByUid: 'client1',
          openedByRole: 'client',
          reason: 'Faux partnerId.',
          status: 'ouvert',
          createdAt: NOW,
        })
      );
    });

    it('[S11] autorise la mise à jour du motif si ouvert, refuse l’auto-résolution client et autorise l’arbitrage admin', async () => {
      const { client1, admin } = getContexts(testEnv);
      await assertSucceeds(
        updateDoc(doc(client1, 'disputes', 'disp1'), {
          reason: 'Précision ajoutée sur le retard.',
        })
      );
      await assertFails(
        updateDoc(doc(client1, 'disputes', 'disp1'), {
          status: 'resolu_client',
          adminResolutionNote: 'Auto-approuvé.',
        })
      );
      await assertSucceeds(
        updateDoc(doc(admin, 'disputes', 'disp1'), {
          status: 'resolu_client',
          adminResolutionNote: 'Litige arbitré.',
          resolvedAt: NOW,
        })
      );
      await assertSucceeds(deleteDoc(doc(admin, 'disputes', 'disp1')));
    });
  });
});
