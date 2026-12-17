import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  LogIn,
  MapPin,
  MessageCircle,
  Star,
  XCircle,
} from 'lucide-react';
import { useAppStore } from '../../context/AppStoreContext';
import { useAuth } from '../../context/AuthContext';
import { formatCfa } from '../../data/mobileCatalog';
import { buildAdminWhatsAppUrl } from '../../utils/whatsapp';
import { CartCheckoutPanel } from './CartCheckoutPanel';

const BOOKING_STATUS_INFO = {
  en_attente: { label: 'En attente', className: 'text-[#0C74C9] bg-[#E8F3FC]' },
  confirmee: { label: 'Confirmée', className: 'text-emerald-700 bg-emerald-50' },
  en_cours: { label: 'En cours', className: 'text-amber-700 bg-amber-50' },
  terminee: { label: 'Terminée', className: 'text-emerald-800 bg-emerald-50' },
  annulee: { label: 'Annulée', className: 'text-rose-700 bg-rose-50' },
};

export const BookingsScreen: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, firebaseUser } = useAuth();
  const isAuthenticated = Boolean(currentUser && firebaseUser);

  const {
    bookingsSubTab,
    setBookingsSubTab,
    cartTotalCount,
    bookings,
    cancelBooking,
    rateBooking,
  } = useAppStore();

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'done'>('all');
  const [ratingTargetId, setRatingTargetId] = useState<string | null>(null);
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState('');

  const filteredBookings = bookings.filter((b) => {
    if (statusFilter === 'active') {
      return b.status === 'en_attente' || b.status === 'confirmee' || b.status === 'en_cours';
    }
    if (statusFilter === 'done') {
      return b.status === 'terminee' || b.status === 'annulee';
    }
    return true;
  });

  return (
    <div className="bg-white min-h-full pb-28 lg:pb-14">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-5">
        {/* Segmented Switch: Panier vs Mes réservations */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#F2F6FA] rounded-xl sm:max-w-md sm:mx-auto">
          <button
            type="button"
            onClick={() => setBookingsSubTab('panier')}
            className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer tabular-nums ${
              bookingsSubTab === 'panier'
                ? 'bg-white text-[#0C74C9] shadow-xs'
                : 'text-[#64748B] hover:text-[#1E293B]'
            }`}
          >
            Panier ({cartTotalCount})
          </button>
          <button
            type="button"
            onClick={() => setBookingsSubTab('historique')}
            className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer tabular-nums ${
              bookingsSubTab === 'historique'
                ? 'bg-white text-[#0C74C9] shadow-xs'
                : 'text-[#64748B] hover:text-[#1E293B]'
            }`}
          >
            Mes réservations ({isAuthenticated ? bookings.length : 0})
          </button>
        </div>

        {/* ONGLET PANIER */}
        {bookingsSubTab === 'panier' && <CartCheckoutPanel layout="page" />}

        {/* ONGLET MES RÉSERVATIONS */}
        {bookingsSubTab === 'historique' && (
          !isAuthenticated ? (
            <div className="bg-[#F2F6FA] rounded-2xl p-8 sm:p-12 text-center space-y-4 mt-2 max-w-lg mx-auto">
              <div className="w-14 h-14 rounded-full bg-[#E5F2FC] text-[#0C74C9] flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm sm:text-base font-bold text-[#1E293B]">
                  Connectez-vous pour accéder à vos réservations
                </p>
                <p className="text-xs sm:text-sm text-[#64748B]">
                  Vos réservations en cours, votre historique et le suivi en direct sont accessibles uniquement aux comptes connectés.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/connexion', { state: { from: '/reservations' } })}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>Se connecter</span>
              </button>
            </div>
          ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-1.5 sm:justify-center">
              {(
                [
                  ['all', 'Toutes'],
                  ['active', 'En cours'],
                  ['done', 'Passées'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    statusFilter === key
                      ? 'bg-[#0C74C9] text-white'
                      : 'bg-[#F2F6FA] text-[#64748B] hover:text-[#1E293B]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {filteredBookings.length === 0 ? (
              <div className="bg-[#F2F6FA] rounded-2xl p-8 sm:p-12 text-center space-y-3 mt-2 max-w-lg mx-auto">
                <div className="w-14 h-14 rounded-full bg-[#E5F2FC] text-[#0C74C9] flex items-center justify-center mx-auto">
                  <Calendar className="w-6 h-6" />
                </div>
                <p className="text-sm sm:text-base font-bold text-[#1E293B]">
                  Aucune réservation
                </p>
                <p className="text-xs sm:text-sm text-[#64748B]">
                  Vos demandes de services confirmées apparaîtront ici pour suivre l’intervention en temps réel.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredBookings.map((booking) => {
                  const st = BOOKING_STATUS_INFO[booking.status];
                  return (
                    <div
                      key={booking.id}
                      className="bg-white rounded-2xl border border-slate-100 shadow-xs p-4 space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#1E293B]">
                            #{booking.id}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md ${st.className}`}
                          >
                            {st.label}
                          </span>
                        </div>

                        <div className="space-y-1">
                          {booking.items.map((it) => (
                            <div
                              key={it.serviceId}
                              className="flex justify-between text-xs text-[#1E293B]"
                            >
                              <span className="truncate pr-2">
                                {it.title} × {it.quantity}
                              </span>
                              <span className="font-semibold tabular-nums shrink-0">
                                {formatCfa(it.priceFcfa * it.quantity)}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-[#64748B] pt-1.5 border-t border-slate-100">
                          <span className="flex items-center gap-1 truncate">
                            <MapPin className="w-3.5 h-3.5 text-[#0C74C9] shrink-0" />
                            <span className="truncate">{booking.location}</span>
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            <Clock className="w-3.5 h-3.5" />
                            {new Date(booking.createdAt).toLocaleDateString('fr-FR', {
                              day: 'numeric',
                              month: 'short',
                            })}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
                          <div>
                            <span className="text-[11px] text-[#64748B] block">Total</span>
                            <span className="text-sm font-bold text-[#0C74C9] tabular-nums">
                              {formatCfa(booking.totalFcfa)}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            {(() => {
                              const waUrl = buildAdminWhatsAppUrl(
                                `Bonjour MS-Bukata, suivi de ma réservation #${booking.id} à ${booking.location}.`
                              );
                              if (!waUrl) return null;
                              return (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[36px] px-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold flex items-center gap-1"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>WhatsApp</span>
                                </a>
                              );
                            })()}

                            {booking.status === 'en_attente' && (
                              <button
                                type="button"
                                onClick={() => cancelBooking(booking.id)}
                                className="min-h-[36px] px-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Annuler</span>
                              </button>
                            )}

                            {booking.status !== 'annulee' && !booking.rating && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRatingTargetId(booking.id);
                                  setRatingStars(5);
                                  setRatingComment('');
                                }}
                                className="min-h-[36px] px-3 rounded-xl bg-[#0C74C9] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Star className="w-3.5 h-3.5" />
                                <span>Noter</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {booking.rating && (
                          <div className="bg-[#F2F6FA] rounded-xl p-2 text-[11px] text-[#1E293B] flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>
                              Votre note : <strong>{booking.rating}/5</strong>
                              {booking.reviewComment ? ` — "${booking.reviewComment}"` : ''}
                            </span>
                          </div>
                        )}

                        {ratingTargetId === booking.id && (
                          <div className="bg-[#F2F6FA] rounded-xl p-3 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[#1E293B]">
                                Évaluer l’intervention
                              </span>
                              <div className="flex items-center gap-1">
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <button
                                    key={n}
                                    type="button"
                                    onClick={() => setRatingStars(n)}
                                    className="p-0.5 cursor-pointer"
                                  >
                                    <Star
                                      className={`w-4 h-4 ${
                                        ratingStars >= n
                                          ? 'text-[#FF9800] fill-[#FF9800]'
                                          : 'text-slate-300'
                                      }`}
                                    />
                                  </button>
                                ))}
                              </div>
                            </div>
                            <input
                              type="text"
                              value={ratingComment}
                              onChange={(e) => setRatingComment(e.target.value)}
                              placeholder="Votre avis rapide..."
                              className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setRatingTargetId(null)}
                                className="px-3 py-1.5 text-xs text-[#64748B] cursor-pointer"
                              >
                                Annuler
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  rateBooking(booking.id, ratingStars, ratingComment);
                                  setRatingTargetId(null);
                                }}
                                className="px-3 py-1.5 rounded-lg bg-[#0C74C9] text-white text-xs font-bold cursor-pointer"
                              >
                                Valider
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          )
        )}
      </div>
    </div>
  );
};
