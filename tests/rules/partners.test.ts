import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { createRulesTestEnv, getContexts, seedBaseData } from './setup';
import { NOW, PARTNER_ACTIVE_IT } from './fixtures';

let testEnv: RulesTestEnvironment;

function makePartnerUser(uid: string) {
  return {
    uid,
    phone: '22796008811',
    syntheticEmail: '22796008811@bukata.app',
    fullName: 'Sahel Elec Test',
    role: 'partner',
    niameyZone: 'Plateau (Commune I)',
    createdAt: NOW,
  };
}

function makePartnerPrivate(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    uid,
    fullName: 'Sahel Elec Test',
    businessName: 'Sahel Elec Niamey',
    phone: '22796008811',
    verticalId: 'electrical',
    status: 'en_validation',
    isExclusive: false,
    indicativePriceLabel: 'Sur devis',
    basePriceFcfa: 0,
    zones: ['Plateau (Commune I)'],
    bio: 'Installations et dépannage.',
    availabilityNote: 'Lun-Sam 08h-19h',
    warningCount: 0,
    antiBypassAcceptedAt: NOW,
    createdAt: NOW,
    ...overrides,
  };
}

function makePartnerPublic(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    uid,
    businessName: 'Sahel Elec Niamey',
    verticalId: 'electrical',
    status: 'en_validation',
    isExclusive: false,
    indicativePriceLabel: 'Sur devis',
    basePriceFcfa: 0,
    zones: ['Plateau (Commune I)'],
    bio: 'Installations et dépannage.',
    availabilityNote: 'Lun-Sam 08h-19h',
    createdAt: NOW,
    ...overrides,
  };
}

describe('Firestore Rules — partners, partnerPublic, partnerCatalogs', () => {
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

  describe('partners (ÉTAPE D verrouillé)', () => {
    it('refuse get et list à un visiteur non connecté', async () => {
      const { unauth } = getContexts(testEnv);
      await assertFails(getDoc(doc(unauth, 'partners', 'partnerActiveIt')));
      await assertFails(getDocs(collection(unauth, 'partners')));
    });

    it('refuse get et list à un client', async () => {
      const { client1 } = getContexts(testEnv);
      await assertFails(getDoc(doc(client1, 'partners', 'partnerActiveIt')));
      await assertFails(getDocs(collection(client1, 'partners')));
    });

    it('autorise un partenaire à lire son propre document et refuse celui d’un autre ou list', async () => {
      const { partnerActiveIt } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(partnerActiveIt, 'partners', 'partnerActiveIt')));
      await assertFails(getDoc(doc(partnerActiveIt, 'partners', 'partnerSuspended')));
      await assertFails(getDocs(collection(partnerActiveIt, 'partners')));
    });

    it('autorise un admin à lire un partenaire et lister /partners', async () => {
      const { admin } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(admin, 'partners', 'partnerActiveIt')));
      await assertSucceeds(getDocs(collection(admin, 'partners')));
    });

    it('autorise la création partenaire complète (users + partners + partnerPublic) en writeBatch', async () => {
      const { partnerNew } = getContexts(testEnv);
      const batch = writeBatch(partnerNew);
      batch.set(doc(partnerNew, 'users', 'partnerNew1'), makePartnerUser('partnerNew1'));
      batch.set(doc(partnerNew, 'partners', 'partnerNew1'), makePartnerPrivate('partnerNew1'));
      batch.set(
        doc(partnerNew, 'partnerPublic', 'partnerNew1'),
        makePartnerPublic('partnerNew1')
      );
      await assertSucceeds(batch.commit());
    });

    it('documente le comportement réel : inscription (users + partners) sans partnerPublic est actuellement autorisée par les règles', async () => {
      const { partnerNew } = getContexts(testEnv);
      const batch = writeBatch(partnerNew);
      batch.set(doc(partnerNew, 'users', 'partnerNew1'), makePartnerUser('partnerNew1'));
      batch.set(doc(partnerNew, 'partners', 'partnerNew1'), makePartnerPrivate('partnerNew1'));
      await assertSucceeds(batch.commit());
    });

    it('refuse la création partenaire avec status actif, isExclusive true ou customCommissionRate', async () => {
      const { partnerNew } = getContexts(testEnv);

      for (const override of [
        { status: 'actif' },
        { isExclusive: true },
        { customCommissionRate: 0 },
      ]) {
        const batch = writeBatch(partnerNew);
        batch.set(doc(partnerNew, 'users', 'partnerNew1'), makePartnerUser('partnerNew1'));
        batch.set(
          doc(partnerNew, 'partners', 'partnerNew1'),
          makePartnerPrivate('partnerNew1', override)
        );
        await assertFails(batch.commit());
      }
    });

    it('autorise un partenaire à modifier ses champs profil autorisés', async () => {
      const { partnerActiveIt } = getContexts(testEnv);
      await assertSucceeds(
        updateDoc(doc(partnerActiveIt, 'partners', 'partnerActiveIt'), {
          bio: 'Nouvelle bio certifiée.',
          availabilityNote: 'Lun-Dim 08h-20h',
          indicativePriceLabel: '18 000 FCFA',
          basePriceFcfa: 18000,
          zones: ['Plateau (Commune I)', 'Lazaret (Commune II)'],
        })
      );
    });

    it('[S9] refuse à un partenaire suspendu de passer actif ou modifier customCommissionRate', async () => {
      const { partnerSuspended } = getContexts(testEnv);
      await assertFails(
        updateDoc(doc(partnerSuspended, 'partners', 'partnerSuspended'), { status: 'actif' })
      );
      await assertFails(
        updateDoc(doc(partnerSuspended, 'partners', 'partnerSuspended'), {
          customCommissionRate: 0,
        })
      );
    });

    it('refuse delete par le partenaire et autorise create/update/delete par l’admin', async () => {
      const { partnerActiveIt, admin } = getContexts(testEnv);
      await assertFails(deleteDoc(doc(partnerActiveIt, 'partners', 'partnerActiveIt')));

      await assertSucceeds(
        setDoc(
          doc(admin, 'partners', 'partnerAdminCreated'),
          makePartnerPrivate('partnerAdminCreated', { status: 'actif' })
        )
      );
      await assertSucceeds(
        updateDoc(doc(admin, 'partners', 'partnerAdminCreated'), {
          status: 'suspendu',
          customCommissionRate: 14,
        })
      );
      await assertSucceeds(deleteDoc(doc(admin, 'partners', 'partnerAdminCreated')));
    });
  });

  describe('partnerPublic', () => {
    it('autorise get et list publics (visiteur et client)', async () => {
      const { unauth, client1 } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(unauth, 'partnerPublic', 'partnerActiveIt')));
      await assertSucceeds(getDocs(collection(unauth, 'partnerPublic')));
      await assertSucceeds(getDoc(doc(client1, 'partnerPublic', 'partnerActiveIt')));
      await assertSucceeds(getDocs(collection(client1, 'partnerPublic')));
    });

    it('refuse la création contenant phone, status actif ou isExclusive true', async () => {
      const { partnerNew } = getContexts(testEnv);

      for (const override of [{ phone: '22796008811' }, { status: 'actif' }, { isExclusive: true }]) {
        const batch = writeBatch(partnerNew);
        batch.set(doc(partnerNew, 'users', 'partnerNew1'), makePartnerUser('partnerNew1'));
        batch.set(doc(partnerNew, 'partners', 'partnerNew1'), makePartnerPrivate('partnerNew1'));
        batch.set(
          doc(partnerNew, 'partnerPublic', 'partnerNew1'),
          makePartnerPublic('partnerNew1', override)
        );
        await assertFails(batch.commit());
      }
    });

    it('autorise une mise à jour cohérente de partners et partnerPublic dans le même writeBatch', async () => {
      const { partnerActiveIt } = getContexts(testEnv);
      const updates = {
        bio: 'Bio synchronisée en lot.',
        availabilityNote: 'Lun-Sam 07h30-19h30',
        indicativePriceLabel: '20 000 FCFA',
        basePriceFcfa: 20000,
        zones: ['Plateau (Commune I)', 'Kouara Kano (Commune I)'],
      };
      const batch = writeBatch(partnerActiveIt);
      batch.update(doc(partnerActiveIt, 'partners', 'partnerActiveIt'), updates);
      batch.update(doc(partnerActiveIt, 'partnerPublic', 'partnerActiveIt'), updates);
      await assertSucceeds(batch.commit());
    });

    it('refuse une mise à jour incohérente de partnerPublic (sans partners ou valeurs différentes)', async () => {
      const { partnerActiveIt } = getContexts(testEnv);
      // Sans mettre à jour partners
      await assertFails(
        updateDoc(doc(partnerActiveIt, 'partnerPublic', 'partnerActiveIt'), {
          bio: 'Modification isolée interdite.',
        })
      );

      // Avec bio différente dans le même writeBatch
      const batch = writeBatch(partnerActiveIt);
      batch.update(doc(partnerActiveIt, 'partners', 'partnerActiveIt'), {
        bio: 'Bio A',
      });
      batch.update(doc(partnerActiveIt, 'partnerPublic', 'partnerActiveIt'), {
        bio: 'Bio B',
      });
      await assertFails(batch.commit());
    });

    it('refuse à un partenaire de modifier status ou isExclusive même dans un writeBatch synchronisé', async () => {
      const { partnerSuspended } = getContexts(testEnv);
      const batch = writeBatch(partnerSuspended);
      batch.update(doc(partnerSuspended, 'partners', 'partnerSuspended'), { status: 'actif' });
      batch.update(doc(partnerSuspended, 'partnerPublic', 'partnerSuspended'), { status: 'actif' });
      await assertFails(batch.commit());

      const batch2 = writeBatch(partnerSuspended);
      batch2.update(doc(partnerSuspended, 'partners', 'partnerSuspended'), { isExclusive: true });
      batch2.update(doc(partnerSuspended, 'partnerPublic', 'partnerSuspended'), {
        isExclusive: true,
      });
      await assertFails(batch2.commit());
    });

    it('refuse delete par le partenaire et autorise create/update/delete par l’admin', async () => {
      const { partnerActiveIt, admin } = getContexts(testEnv);
      await assertFails(deleteDoc(doc(partnerActiveIt, 'partnerPublic', 'partnerActiveIt')));

      await assertSucceeds(
        setDoc(
          doc(admin, 'partnerPublic', 'partnerAdminPub'),
          makePartnerPublic('partnerAdminPub', { status: 'actif', isExclusive: true })
        )
      );
      await assertSucceeds(
        updateDoc(doc(admin, 'partnerPublic', 'partnerAdminPub'), { status: 'suspendu' })
      );
      await assertSucceeds(deleteDoc(doc(admin, 'partnerPublic', 'partnerAdminPub')));
    });
  });

  describe('partnerCatalogs', () => {
    it('autorise get et list publics', async () => {
      const { unauth } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(unauth, 'partnerCatalogs', 'catalog1')));
      await assertSucceeds(getDocs(collection(unauth, 'partnerCatalogs')));
    });

    it('autorise un partenaire actif à créer et modifier son item avec imageUrl https', async () => {
      const { partnerActiveIt } = getContexts(testEnv);
      await assertSucceeds(
        setDoc(doc(partnerActiveIt, 'partnerCatalogs', 'catalogNew'), {
          id: 'catalogNew',
          partnerId: PARTNER_ACTIVE_IT.uid,
          verticalId: 'it_services',
          title: 'Configuration Wi-Fi',
          priceFcfa: 10000,
          isActive: true,
          imageUrl: 'https://cdn.example.com/wifi.webp',
          createdAt: NOW,
        })
      );
      await assertSucceeds(
        updateDoc(doc(partnerActiveIt, 'partnerCatalogs', 'catalogNew'), {
          imageUrl: 'https://cdn.example.com/wifi-v2.webp',
          updatedAt: NOW,
        })
      );
    });

    it('refuse imageUrl non https (http:// ou javascript:)', async () => {
      const { partnerActiveIt } = getContexts(testEnv);
      await assertFails(
        updateDoc(doc(partnerActiveIt, 'partnerCatalogs', 'catalog1'), {
          imageUrl: 'http://insecure.example.com/photo.png',
        })
      );
      await assertFails(
        updateDoc(doc(partnerActiveIt, 'partnerCatalogs', 'catalog1'), {
          imageUrl: 'javascript:alert(1)',
        })
      );
    });

    it('refuse create, update et delete à un partenaire suspendu', async () => {
      const { partnerSuspended } = getContexts(testEnv);
      await assertFails(
        setDoc(doc(partnerSuspended, 'partnerCatalogs', 'catalogSuspNew'), {
          id: 'catalogSuspNew',
          partnerId: 'partnerSuspended',
          verticalId: 'it_services',
          title: 'Service interdit',
          priceFcfa: 5000,
          isActive: true,
          createdAt: NOW,
        })
      );
      await assertFails(
        updateDoc(doc(partnerSuspended, 'partnerCatalogs', 'catalogSuspended'), {
          priceFcfa: 12000,
        })
      );
      await assertFails(deleteDoc(doc(partnerSuspended, 'partnerCatalogs', 'catalogSuspended')));
    });

    it('refuse update et delete sur l’item d’un autre partenaire', async () => {
      const { partnerActiveIt } = getContexts(testEnv);
      await assertFails(
        updateDoc(doc(partnerActiveIt, 'partnerCatalogs', 'catalogOther'), {
          title: 'Détournement',
        })
      );
      await assertFails(deleteDoc(doc(partnerActiveIt, 'partnerCatalogs', 'catalogOther')));
    });

    it('autorise create, update et delete par l’admin', async () => {
      const { admin } = getContexts(testEnv);
      await assertSucceeds(
        setDoc(doc(admin, 'partnerCatalogs', 'catalogAdmin'), {
          id: 'catalogAdmin',
          partnerId: 'partnerActiveIt',
          verticalId: 'it_services',
          title: 'Forfait admin',
          priceFcfa: 20000,
          isActive: true,
          createdAt: NOW,
        })
      );
      await assertSucceeds(
        updateDoc(doc(admin, 'partnerCatalogs', 'catalogAdmin'), { isActive: false })
      );
      await assertSucceeds(deleteDoc(doc(admin, 'partnerCatalogs', 'catalogAdmin')));
    });
  });
});
