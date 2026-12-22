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
import { NOW, REQ_PENDING } from './fixtures';

let testEnv: RulesTestEnvironment;

describe('Firestore Rules — notifications, auditLogs, fcmTokens, logs, settings, services, serviceCategories, zones', () => {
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

  describe('notifications', () => {
    it('[S10] refuse get et update read à un tiers, autorise le destinataire', async () => {
      const { client2, partnerActiveIt } = getContexts(testEnv);
      await assertFails(getDoc(doc(client2, 'notifications', 'notif1')));
      await assertFails(updateDoc(doc(client2, 'notifications', 'notif1'), { read: true }));

      await assertSucceeds(getDoc(doc(partnerActiveIt, 'notifications', 'notif1')));
      await assertSucceeds(updateDoc(doc(partnerActiveIt, 'notifications', 'notif1'), { read: true }));
      await assertSucceeds(deleteDoc(doc(partnerActiveIt, 'notifications', 'notif1')));
    });

    it('autorise la création entre les deux parties d’une demande (et vers admins) via writeBatch', async () => {
      const { client1, partnerActiveIt } = getContexts(testEnv);
      const batch = writeBatch(client1);
      batch.set(doc(client1, 'requests', 'reqBatchNotif'), {
        ...REQ_PENDING,
        id: 'reqBatchNotif',
        createdAt: NOW,
        updatedAt: NOW,
      });
      batch.set(doc(client1, 'notifications', 'notifToPartner'), {
        id: 'notifToPartner',
        recipientId: 'partnerActiveIt',
        senderId: 'client1',
        requestId: 'reqBatchNotif',
        title: 'Nouvelle demande',
        message: 'Une demande a été créée.',
        read: false,
        createdAt: NOW,
      });
      batch.set(doc(client1, 'notifications', 'notifToAdmins'), {
        id: 'notifToAdmins',
        recipientId: 'admins',
        senderId: 'client1',
        requestId: 'reqBatchNotif',
        title: 'Alerte demande',
        message: 'Nouvelle demande en attente.',
        read: false,
        createdAt: NOW,
      });
      await assertSucceeds(batch.commit());

      await assertSucceeds(
        setDoc(doc(partnerActiveIt, 'notifications', 'notifToClient'), {
          id: 'notifToClient',
          recipientId: 'client1',
          senderId: 'partnerActiveIt',
          requestId: 'reqBatchNotif',
          title: 'Mise à jour',
          message: 'Votre demande est prise en compte.',
          read: false,
          createdAt: NOW,
        })
      );
    });

    it('refuse une notification vers un tiers ou sans requestId pour un non-admin', async () => {
      const { client1 } = getContexts(testEnv);
      await assertFails(
        setDoc(doc(client1, 'notifications', 'notifThirdParty'), {
          id: 'notifThirdParty',
          recipientId: 'client2',
          senderId: 'client1',
          requestId: 'reqPending',
          title: 'Spam tiers',
          message: 'Non autorisé.',
          read: false,
          createdAt: NOW,
        })
      );
      await assertFails(
        setDoc(doc(client1, 'notifications', 'notifNoReq'), {
          id: 'notifNoReq',
          recipientId: 'partnerActiveIt',
          senderId: 'client1',
          title: 'Sans demande',
          message: 'Non autorisé.',
          read: false,
          createdAt: NOW,
        })
      );
    });

    it('autorise un admin à créer une notification sans requestId et à lister', async () => {
      const { admin } = getContexts(testEnv);
      await assertSucceeds(getDocs(collection(admin, 'notifications')));
      await assertSucceeds(
        setDoc(doc(admin, 'notifications', 'notifAdminAlert'), {
          id: 'notifAdminAlert',
          recipientId: 'partnerActiveIt',
          senderId: 'admin1',
          title: 'Avertissement',
          message: 'Merci de régulariser votre situation.',
          read: false,
          createdAt: NOW,
        })
      );
    });
  });

  describe('auditLogs', () => {
    it('refuse get, list et create à un client ou partenaire', async () => {
      const { client1, partnerActiveIt } = getContexts(testEnv);
      await assertFails(getDoc(doc(client1, 'auditLogs', 'audit1')));
      await assertFails(getDocs(collection(client1, 'auditLogs')));
      await assertFails(
        setDoc(doc(partnerActiveIt, 'auditLogs', 'auditFake'), {
          id: 'auditFake',
          action: 'FAKE',
          actorUid: 'partnerActiveIt',
          actorName: 'Fake',
          targetCollection: 'partners',
          targetId: 'partnerActiveIt',
          details: 'Tentative.',
          createdAt: NOW,
        })
      );
    });

    it('[S12] autorise get/list/create par l’admin mais refuse update et delete même à l’admin', async () => {
      const { admin } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(admin, 'auditLogs', 'audit1')));
      await assertSucceeds(getDocs(collection(admin, 'auditLogs')));
      await assertSucceeds(
        setDoc(doc(admin, 'auditLogs', 'audit2'), {
          id: 'audit2',
          action: 'SETTINGS_UPDATED',
          actorUid: 'admin1',
          actorName: 'Admin Plateforme',
          targetCollection: 'settings',
          targetId: 'commissions',
          details: 'Mise à jour des taux.',
          createdAt: NOW,
        })
      );
      await assertFails(updateDoc(doc(admin, 'auditLogs', 'audit1'), { details: 'Altéré.' }));
      await assertFails(deleteDoc(doc(admin, 'auditLogs', 'audit1')));
    });
  });

  describe('fcmTokens', () => {
    it('refuse get, list et delete du token d’un tiers', async () => {
      const { client2 } = getContexts(testEnv);
      await assertFails(getDoc(doc(client2, 'fcmTokens', 'fcmClient1')));
      await assertFails(getDocs(collection(client2, 'fcmTokens')));
      await assertFails(deleteDoc(doc(client2, 'fcmTokens', 'fcmClient1')));
    });

    it('autorise le propriétaire avec son vrai rôle et refuse role admin ou partner forgé', async () => {
      const { client1 } = getContexts(testEnv);
      await assertSucceeds(
        setDoc(doc(client1, 'fcmTokens', 'fcmClient1New'), {
          id: 'fcmClient1New',
          userId: 'client1',
          role: 'client',
          token: 'valid-token-client-123456',
          platform: 'web',
          enabled: true,
          createdAt: NOW,
          updatedAt: NOW,
        })
      );
      await assertFails(
        setDoc(doc(client1, 'fcmTokens', 'fcmForgeAdmin'), {
          id: 'fcmForgeAdmin',
          userId: 'client1',
          role: 'admin',
          token: 'valid-token-forge-123456',
          platform: 'web',
          enabled: true,
          createdAt: NOW,
          updatedAt: NOW,
        })
      );
      await assertFails(
        setDoc(doc(client1, 'fcmTokens', 'fcmForgePartner'), {
          id: 'fcmForgePartner',
          userId: 'client1',
          role: 'partner',
          token: 'valid-token-forge-654321',
          platform: 'web',
          enabled: true,
          createdAt: NOW,
          updatedAt: NOW,
        })
      );
      await assertSucceeds(
        updateDoc(doc(client1, 'fcmTokens', 'fcmClient1New'), {
          enabled: false,
          updatedAt: NOW,
        })
      );
      await assertSucceeds(deleteDoc(doc(client1, 'fcmTokens', 'fcmClient1New')));
    });

    it('autorise un admin à lister et créer son token avec role admin', async () => {
      const { admin } = getContexts(testEnv);
      await assertSucceeds(getDocs(collection(admin, 'fcmTokens')));
      await assertSucceeds(
        setDoc(doc(admin, 'fcmTokens', 'fcmAdmin1'), {
          id: 'fcmAdmin1',
          userId: 'admin1',
          role: 'admin',
          token: 'valid-admin-fcm-token-123',
          platform: 'web',
          enabled: true,
          createdAt: NOW,
          updatedAt: NOW,
        })
      );
    });
  });

  describe('logs', () => {
    it('refuse list au client, autorise get de son propre log et refuse celui d’un tiers', async () => {
      const { client1, client2 } = getContexts(testEnv);
      await assertFails(getDocs(collection(client1, 'logs')));
      await assertSucceeds(getDoc(doc(client1, 'logs', 'log1')));
      await assertFails(getDoc(doc(client2, 'logs', 'log1')));
    });

    it('autorise actorRole client avec <= 12 clés metadata et refuse actorRole admin/system ou > 12 clés', async () => {
      const { client1 } = getContexts(testEnv);
      await assertSucceeds(
        setDoc(doc(client1, 'logs', 'logClientOk'), {
          id: 'logClientOk',
          action: 'ACTION_CLIENT',
          actorUid: 'client1',
          actorName: 'Amadou',
          actorRole: 'client',
          targetCollection: 'requests',
          targetId: 'reqPending',
          details: 'Action légitime.',
          metadata: { k1: 1, k2: 2 },
          createdAt: NOW,
        })
      );
      await assertFails(
        setDoc(doc(client1, 'logs', 'logSpoofAdmin'), {
          id: 'logSpoofAdmin',
          action: 'FAKE_ADMIN',
          actorUid: 'client1',
          actorName: 'Amadou',
          actorRole: 'admin',
          targetCollection: 'users',
          targetId: 'client1',
          details: 'Usurpation admin.',
          createdAt: NOW,
        })
      );
      await assertFails(
        setDoc(doc(client1, 'logs', 'logSpoofSystem'), {
          id: 'logSpoofSystem',
          action: 'FAKE_SYSTEM',
          actorUid: 'client1',
          actorName: 'Amadou',
          actorRole: 'system',
          targetCollection: 'users',
          targetId: 'client1',
          details: 'Usurpation system.',
          createdAt: NOW,
        })
      );
      const tooManyKeys = Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`k${i}`, i]));
      await assertFails(
        setDoc(doc(client1, 'logs', 'logTooManyKeys'), {
          id: 'logTooManyKeys',
          action: 'OVERFLOW',
          actorUid: 'client1',
          actorName: 'Amadou',
          actorRole: 'client',
          targetCollection: 'requests',
          targetId: 'reqPending',
          details: 'Trop de clés metadata.',
          metadata: tooManyKeys,
          createdAt: NOW,
        })
      );
    });

    it('autorise list et actorRole system par l’admin mais refuse update et delete', async () => {
      const { admin } = getContexts(testEnv);
      await assertSucceeds(getDocs(collection(admin, 'logs')));
      await assertSucceeds(
        setDoc(doc(admin, 'logs', 'logSystemOk'), {
          id: 'logSystemOk',
          action: 'SYSTEM_AUDIT',
          actorUid: 'admin1',
          actorName: 'Admin Plateforme',
          actorRole: 'system',
          targetCollection: 'settings',
          targetId: 'commissions',
          details: 'Opération système.',
          createdAt: NOW,
        })
      );
      await assertFails(updateDoc(doc(admin, 'logs', 'log1'), { details: 'Altéré.' }));
      await assertFails(deleteDoc(doc(admin, 'logs', 'log1')));
    });
  });

  describe('settings', () => {
    it('autorise get et list publics', async () => {
      const { unauth } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(unauth, 'settings', 'commissions')));
      await assertSucceeds(getDocs(collection(unauth, 'settings')));
    });

    it('[S2] refuse write par usurpation e-mail admin@example.com non vérifié absent de /admins et par un client', async () => {
      const { spoofAdmin, client1 } = getContexts(testEnv);
      await assertFails(
        updateDoc(doc(spoofAdmin, 'settings', 'commissions'), {
          updatedAt: NOW,
          updatedByUid: 'spoofAdmin1',
        })
      );
      await assertFails(
        updateDoc(doc(client1, 'settings', 'commissions'), {
          updatedAt: NOW,
          updatedByUid: 'client1',
        })
      );
    });

    it('autorise create, update et delete par l’admin', async () => {
      const { admin } = getContexts(testEnv);
      await assertSucceeds(
        setDoc(doc(admin, 'settings', 'general'), {
          platformName: 'MS-Bukata',
          city: 'Niamey',
          slaHours: 24,
          updatedAt: NOW,
          updatedByUid: 'admin1',
        })
      );
      await assertSucceeds(
        updateDoc(doc(admin, 'settings', 'general'), {
          slaHours: 12,
          updatedAt: NOW,
        })
      );
      await assertSucceeds(deleteDoc(doc(admin, 'settings', 'general')));
    });
  });

  describe('services', () => {
    it('autorise get/list publics, refuse écriture client/partenaire, autorise CRUD admin', async () => {
      const { unauth, client1, partnerActiveIt, admin } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(unauth, 'services', 'it_services')));
      await assertSucceeds(getDocs(collection(unauth, 'services')));
      await assertFails(deleteDoc(doc(client1, 'services', 'it_services')));
      await assertFails(updateDoc(doc(partnerActiveIt, 'services', 'it_services'), { order: 2 }));

      await assertSucceeds(
        setDoc(doc(admin, 'services', 'tutoring'), {
          id: 'tutoring',
          categoryId: 'cat1',
          categoryLabel: 'Services numériques',
          order: 2,
          title: 'Tutorat & Soutien Scolaire',
          shortTitle: 'Tutorat',
          billingModelLabel: 'Tarif horaire',
          commissionRuleLabel: '10 %',
          settlementCycle: 'mensuel',
          settlementCycleLabel: 'Mensuel',
          targetPartnerCapacity: '10 tuteurs',
          description: 'Cours particuliers à domicile à Niamey.',
          examples: ['Mathématiques'],
        })
      );
      await assertSucceeds(updateDoc(doc(admin, 'services', 'tutoring'), { order: 3 }));
      await assertSucceeds(deleteDoc(doc(admin, 'services', 'tutoring')));
    });
  });

  describe('serviceCategories', () => {
    it('autorise get/list publics, refuse écriture client/partenaire, autorise CRUD admin', async () => {
      const { unauth, client1, partnerActiveIt, admin } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(unauth, 'serviceCategories', 'cat1')));
      await assertSucceeds(getDocs(collection(unauth, 'serviceCategories')));
      await assertFails(deleteDoc(doc(client1, 'serviceCategories', 'cat1')));
      await assertFails(updateDoc(doc(partnerActiveIt, 'serviceCategories', 'cat1'), { order: 9 }));

      await assertSucceeds(
        setDoc(doc(admin, 'serviceCategories', 'cat2'), {
          id: 'cat2',
          label: 'Éducation',
          description: 'Cours et accompagnement scolaire.',
          order: 2,
          isActive: true,
          createdAt: NOW,
        })
      );
      await assertSucceeds(updateDoc(doc(admin, 'serviceCategories', 'cat2'), { isActive: false }));
      await assertSucceeds(deleteDoc(doc(admin, 'serviceCategories', 'cat2')));
    });
  });

  describe('zones', () => {
    it('autorise get/list publics, refuse écriture client/partenaire, autorise CRUD admin', async () => {
      const { unauth, client1, partnerActiveIt, admin } = getContexts(testEnv);
      await assertSucceeds(getDoc(doc(unauth, 'zones', 'zone1')));
      await assertSucceeds(getDocs(collection(unauth, 'zones')));
      await assertFails(deleteDoc(doc(client1, 'zones', 'zone1')));
      await assertFails(updateDoc(doc(partnerActiveIt, 'zones', 'zone1'), { isActive: false }));

      await assertSucceeds(
        setDoc(doc(admin, 'zones', 'zone2'), {
          id: 'zone2',
          name: 'Lazaret (Commune II)',
          commune: 'Commune II',
          isActive: true,
          order: 2,
          createdAt: NOW,
        })
      );
      await assertSucceeds(updateDoc(doc(admin, 'zones', 'zone2'), { order: 5 }));
      await assertSucceeds(deleteDoc(doc(admin, 'zones', 'zone2')));
    });
  });
});
