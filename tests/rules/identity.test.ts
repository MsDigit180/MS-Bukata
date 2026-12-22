import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { createRulesTestEnv, getContexts, seedBaseData } from './setup';
import { CLIENT_1, NOW } from './fixtures';

let testEnv: RulesTestEnvironment;

function makeNewPartnerUser(uid: string) {
  return {
    uid,
    phone: '22796009999',
    syntheticEmail: '22796009999@bukata.app',
    fullName: 'Nouveau Partenaire',
    role: 'partner',
    niameyZone: 'Plateau (Commune I)',
    createdAt: NOW,
  };
}

function makeNewPartnerDoc(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    uid,
    fullName: 'Nouveau Partenaire',
    businessName: 'Atelier Test Niamey',
    phone: '22796009999',
    verticalId: 'it_services',
    status: 'en_validation',
    isExclusive: false,
    indicativePriceLabel: '10 000 FCFA',
    basePriceFcfa: 10000,
    zones: ['Plateau (Commune I)'],
    bio: 'Installation et maintenance.',
    availabilityNote: 'Lun-Sam',
    warningCount: 0,
    antiBypassAcceptedAt: NOW,
    createdAt: NOW,
    ...overrides,
  };
}

function makeNewPartnerPublicDoc(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    uid,
    businessName: 'Atelier Test Niamey',
    verticalId: 'it_services',
    status: 'en_validation',
    isExclusive: false,
    indicativePriceLabel: '10 000 FCFA',
    basePriceFcfa: 10000,
    zones: ['Plateau (Commune I)'],
    bio: 'Installation et maintenance.',
    availabilityNote: 'Lun-Sam',
    createdAt: NOW,
    ...overrides,
  };
}

describe('Firestore Rules — default-deny, users, admins, passwordResets', () => {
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

  describe('default-deny', () => {
    it('refuse get et create sur une collection inconnue (visiteur, client, admin)', async () => {
      const { unauth, client1, admin } = getContexts(testEnv);
      await assertFails(getDoc(doc(unauth, 'unknownCollection', 'doc1')));
      await assertFails(getDoc(doc(client1, 'unknownCollection', 'doc1')));
      await assertFails(getDoc(doc(admin, 'unknownCollection', 'doc1')));
      await assertFails(setDoc(doc(admin, 'unknownCollection', 'doc1'), { x: 1 }));
    });
  });

  describe('users', () => {
    it('refuse get et list à un visiteur non connecté', async () => {
      const { unauth } = getContexts(testEnv);
      await assertFails(getDoc(doc(unauth, 'users', 'client1')));
      await assertFails(getDocs(collection(unauth, 'users')));
    });

    it('autorise un client à lire son propre profil et refuse celui d’un tiers', async () => {
      const { client1 } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(client1, 'users', 'client1')));
      await assertFails(getDoc(doc(client1, 'users', 'client2')));
    });

    it('[S5] refuse list global sur /users à un client, autorise avec filtre uid', async () => {
      const { client1 } = getContexts(testEnv);
      await assertFails(getDocs(collection(client1, 'users')));
      await assertSucceeds(getDocs(query(collection(client1, 'users'), where('uid', '==', 'client1'))));
    });

    it('autorise un admin à lire un profil et lister /users', async () => {
      const { admin } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(admin, 'users', 'client1')));
      await assertSucceeds(getDocs(collection(admin, 'users')));
    });

    it('autorise la création d’un compte client valide par son propriétaire', async () => {
      const { attacker } = getContexts(testEnv);
      await assertSucceeds(
        setDoc(doc(attacker, 'users', 'attacker1'), {
          uid: 'attacker1',
          phone: '22796008888',
          syntheticEmail: '22796008888@bukata.app',
          fullName: 'Nouveau Client',
          role: 'client',
          createdAt: NOW,
        })
      );
    });

    it('[S1] refuse l’élévation de rôle vers admin à l’inscription', async () => {
      const { attacker } = getContexts(testEnv);
      await assertFails(
        setDoc(doc(attacker, 'users', 'attacker1'), {
          uid: 'attacker1',
          phone: '22796008888',
          syntheticEmail: '22796008888@bukata.app',
          fullName: 'Attaquant',
          role: 'admin',
          createdAt: NOW,
        })
      );
    });

    it('refuse la création avec role partner sans partners/{uid} en en_validation', async () => {
      const { partnerNew } = getContexts(testEnv);
      await assertFails(
        setDoc(doc(partnerNew, 'users', 'partnerNew1'), makeNewPartnerUser('partnerNew1'))
      );
    });

    it('autorise l’inscription partenaire complète (users + partners + partnerPublic) en writeBatch', async () => {
      const { partnerNew } = getContexts(testEnv);
      const batch = writeBatch(partnerNew);
      batch.set(doc(partnerNew, 'users', 'partnerNew1'), makeNewPartnerUser('partnerNew1'));
      batch.set(doc(partnerNew, 'partners', 'partnerNew1'), makeNewPartnerDoc('partnerNew1'));
      batch.set(
        doc(partnerNew, 'partnerPublic', 'partnerNew1'),
        makeNewPartnerPublicDoc('partnerNew1')
      );
      await assertSucceeds(batch.commit());
    });

    it('refuse la création d’un profil partenaire contenant tempPasswordHash', async () => {
      const { partnerNew } = getContexts(testEnv);
      const batch = writeBatch(partnerNew);
      batch.set(doc(partnerNew, 'users', 'partnerNew1'), {
        ...makeNewPartnerUser('partnerNew1'),
        tempPasswordHash: 'a'.repeat(64),
      });
      batch.set(doc(partnerNew, 'partners', 'partnerNew1'), makeNewPartnerDoc('partnerNew1'));
      batch.set(
        doc(partnerNew, 'partnerPublic', 'partnerNew1'),
        makeNewPartnerPublicDoc('partnerNew1')
      );
      await assertFails(batch.commit());
    });

    it('autorise un client à modifier ses champs autorisés (fullName, niameyZone, phone, gpsLocation)', async () => {
      const { client1 } = getContexts(testEnv);
      await assertSucceeds(
        updateDoc(doc(client1, 'users', 'client1'), {
          fullName: 'Amadou Diallo Jr',
          niameyZone: 'Lazaret (Commune II)',
          phone: '22796001111',
          gpsLocation: { lat: 13.5127, lng: 2.1128 },
        })
      );
    });

    it('autorise la transition client -> partner en writeBatch avec partners/{uid} en en_validation', async () => {
      const { client1 } = getContexts(testEnv);
      const batch = writeBatch(client1);
      batch.update(doc(client1, 'users', 'client1'), {
        role: 'partner',
        fullName: CLIENT_1.fullName,
        phone: CLIENT_1.phone,
        niameyZone: CLIENT_1.niameyZone,
      });
      batch.set(doc(client1, 'partners', 'client1'), makeNewPartnerDoc('client1'));
      batch.set(doc(client1, 'partnerPublic', 'client1'), makeNewPartnerPublicDoc('client1'));
      await assertSucceeds(batch.commit());
    });

    it('refuse la transition client -> partner sans partners/{uid} ou avec status actif', async () => {
      const { client1 } = getContexts(testEnv);
      await assertFails(
        updateDoc(doc(client1, 'users', 'client1'), {
          role: 'partner',
        })
      );

      const batch = writeBatch(client1);
      batch.update(doc(client1, 'users', 'client1'), { role: 'partner' });
      batch.set(
        doc(client1, 'partners', 'client1'),
        makeNewPartnerDoc('client1', { status: 'actif' })
      );
      await assertFails(batch.commit());
    });

    it('refuse à un client de passer admin, de changer syntheticEmail sans email vérifié ou de forger tempPasswordHash', async () => {
      const { client1 } = getContexts(testEnv);
      await assertFails(updateDoc(doc(client1, 'users', 'client1'), { role: 'admin' }));
      await assertFails(
        updateDoc(doc(client1, 'users', 'client1'), { syntheticEmail: 'other@example.com' })
      );
      await assertFails(
        updateDoc(doc(client1, 'users', 'client1'), { tempPasswordHash: 'b'.repeat(64) })
      );
    });

    it('autorise le propriétaire à supprimer un tempPasswordHash / tempPasswordExpiresAt hérité', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await updateDoc(doc(ctx.firestore(), 'users', 'client1'), {
          tempPasswordHash: 'c'.repeat(64),
          tempPasswordExpiresAt: '2026-12-23T00:00:00Z',
        });
      });

      const { client1 } = getContexts(testEnv);
      await assertSucceeds(
        updateDoc(doc(client1, 'users', 'client1'), {
          tempPasswordHash: deleteField(),
          tempPasswordExpiresAt: deleteField(),
        })
      );
    });

    it('refuse delete par le client et autorise delete par l’admin', async () => {
      const { client1, admin } = getContexts(testEnv);
      await assertFails(deleteDoc(doc(client1, 'users', 'client1')));
      await assertSucceeds(deleteDoc(doc(admin, 'users', 'client1')));
    });
  });

  describe('admins', () => {
    it('refuse get à un visiteur ou un client et list à un client', async () => {
      const { unauth, client1 } = getContexts(testEnv);
      await assertFails(getDoc(doc(unauth, 'admins', 'admin1')));
      await assertFails(getDoc(doc(client1, 'admins', 'admin1')));
      await assertFails(getDocs(collection(client1, 'admins')));
    });

    it('refuse à un client de créer sa propre entrée dans /admins', async () => {
      const { client1 } = getContexts(testEnv);
      await assertFails(
        setDoc(doc(client1, 'admins', 'client1'), {
          uid: 'client1',
          email: 'client1@example.com',
          fullName: 'Fake Admin',
          role: 'admin',
          createdAt: NOW,
        })
      );
    });

    it('autorise un admin à lire, lister, créer, modifier et supprimer une entrée /admins valide', async () => {
      const { admin } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(admin, 'admins', 'admin1')));
      await assertSucceeds(getDocs(collection(admin, 'admins')));
      await assertSucceeds(
        setDoc(doc(admin, 'admins', 'admin2'), {
          uid: 'admin2',
          email: 'admin2@example.com',
          fullName: 'Admin Secondaire',
          role: 'admin',
          createdAt: NOW,
        })
      );
      await assertSucceeds(
        updateDoc(doc(admin, 'admins', 'admin2'), { fullName: 'Admin Secondaire Modifié' })
      );
      await assertSucceeds(deleteDoc(doc(admin, 'admins', 'admin2')));
    });
  });

  describe('passwordResets', () => {
    it('[S13] refuse toute lecture et écriture sans connexion', async () => {
      const { unauth } = getContexts(testEnv);
      await assertFails(getDoc(doc(unauth, 'passwordResets', 'reset1')));
      await assertFails(getDocs(collection(unauth, 'passwordResets')));
      await assertFails(
        setDoc(doc(unauth, 'passwordResets', 'reset2'), {
          id: 'reset2',
          identifierHash: 'd'.repeat(64),
          uid: 'client1',
          createdAt: NOW,
        })
      );
      await assertFails(updateDoc(doc(unauth, 'passwordResets', 'reset1'), { uid: 'attacker1' }));
      await assertFails(deleteDoc(doc(unauth, 'passwordResets', 'reset1')));
    });

    it('[S13] refuse toute lecture et écriture à un client ou partenaire', async () => {
      const { client1, partnerActiveIt } = getContexts(testEnv);
      await assertFails(getDoc(doc(client1, 'passwordResets', 'reset1')));
      await assertFails(getDocs(collection(client1, 'passwordResets')));
      await assertFails(getDoc(doc(partnerActiveIt, 'passwordResets', 'reset1')));
      await assertFails(getDocs(collection(partnerActiveIt, 'passwordResets')));
      await assertFails(deleteDoc(doc(client1, 'passwordResets', 'reset1')));
      await assertFails(
        updateDoc(doc(client1, 'passwordResets', 'reset1'), { recoveryEmail: 'x@example.com' })
      );
    });

    it('[S13] autorise get, list et delete par l’admin mais refuse create et update même à l’admin', async () => {
      const { admin } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(admin, 'passwordResets', 'reset1')));
      await assertSucceeds(getDocs(collection(admin, 'passwordResets')));
      await assertFails(
        setDoc(doc(admin, 'passwordResets', 'resetAdmin'), {
          id: 'resetAdmin',
          identifierHash: 'e'.repeat(64),
          uid: 'client1',
          createdAt: NOW,
        })
      );
      await assertFails(updateDoc(doc(admin, 'passwordResets', 'reset1'), { uid: 'admin1' }));
      await assertSucceeds(deleteDoc(doc(admin, 'passwordResets', 'reset1')));
    });
  });
});
