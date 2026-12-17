import React, { useState } from 'react';
import { MobileCategoryId, MobileServiceItem } from '../data/mobileCatalog';

interface CategoryIllustrationProps {
  categoryId: MobileCategoryId;
  className?: string;
}

export const CategoryIllustration: React.FC<CategoryIllustrationProps> = ({
  categoryId,
  className = 'w-10 h-10',
}) => {
  switch (categoryId) {
    case 'entretien_corporel':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <circle cx="24" cy="24" r="18" fill="#E0F0FF" />
          <path
            d="M19 14c0-2.5 2-4.5 5-4.5s5 2 5 4.5v5a5 5 0 0 1-10 0v-5Z"
            fill="#0C74C9"
            opacity="0.2"
          />
          <circle cx="24" cy="17" r="4.5" stroke="#0C74C9" strokeWidth="2.2" fill="#FFFFFF" />
          <path
            d="M15.5 34c0-4.2 3.8-7 8.5-7s8.5 2.8 8.5 7"
            stroke="#0C74C9"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="#FFFFFF"
          />
          <path
            d="M32 13l3 3m0-3l-3 3"
            stroke="#FF9800"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'administratif_freelance':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="10" y="12" width="28" height="20" rx="3" fill="#FFFFFF" stroke="#0C74C9" strokeWidth="2.2" />
          <path d="M8 35h32" stroke="#0C74C9" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="15" y="17" width="10" height="3" rx="1.5" fill="#FF9800" />
          <rect x="15" y="23" width="18" height="2.5" rx="1.25" fill="#94A3B8" />
          <circle cx="32" cy="18.5" r="2.5" fill="#0C74C9" />
        </svg>
      );

    case 'transport_logistique':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="7" y="15" width="21" height="16" rx="2.5" fill="#FFFFFF" stroke="#0C74C9" strokeWidth="2.2" />
          <path
            d="M28 19h7.5l4.5 5.5V31H28V19Z"
            fill="#E0F0FF"
            stroke="#0C74C9"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="15" cy="33" r="3.5" fill="#FF9800" stroke="#1E293B" strokeWidth="1.8" />
          <circle cx="34" cy="33" r="3.5" fill="#FF9800" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M12 21h9" stroke="#0C74C9" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'menage_entretien':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <path
            d="M27 10l3 14"
            stroke="#0C74C9"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M21 24h14l3 12H16l5-12Z"
            fill="#FFFFFF"
            stroke="#0C74C9"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M22 36v-4m5 4v-5m5 5v-4" stroke="#FF9800" strokeWidth="2" strokeLinecap="round" />
          <circle cx="15" cy="17" r="2.2" fill="#FF9800" />
          <circle cx="35" cy="14" r="1.8" fill="#0C74C9" />
        </svg>
      );

    case 'bricolage':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <path
            d="M15 33L29 19l-4-4-14 14 4 4Z"
            fill="#FFFFFF"
            stroke="#0C74C9"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M26 14.5a6 6 0 0 1 8.5 8.5l-2-2-2.5 2.5 2 2a6 6 0 0 1-6-11Z"
            fill="#FF9800"
            stroke="#1E293B"
            strokeWidth="1.6"
          />
          <path
            d="M15 15l18 18"
            stroke="#0C74C9"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.4"
          />
        </svg>
      );

    case 'electricite':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <circle cx="24" cy="24" r="16" fill="#FFF7ED" />
          <path
            d="M26 9L14 26h9l-2 13 13-18h-9l1-12Z"
            fill="#FF9800"
            stroke="#0C74C9"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'btp':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <path
            d="M12 27c0-6.6 5.4-12 12-12s12 5.4 12 12H12Z"
            fill="#FF9800"
            stroke="#1E293B"
            strokeWidth="2"
          />
          <path d="M9 27h30" stroke="#0C74C9" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M24 11v4" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="14" y="31" width="20" height="7" rx="1.5" fill="#FFFFFF" stroke="#0C74C9" strokeWidth="2" />
          <path d="M24 31v7" stroke="#0C74C9" strokeWidth="1.8" />
        </svg>
      );

    case 'academique':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <path
            d="M24 12L8 19.5 24 27l16-7.5L24 12Z"
            fill="#0C74C9"
            stroke="#0C74C9"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M14 23v8.5c0 2.5 4.5 4.5 10 4.5s10-2 10-4.5V23"
            fill="#FFFFFF"
            stroke="#0C74C9"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M37 21v10" stroke="#FF9800" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="37" cy="32.5" r="2" fill="#FF9800" />
        </svg>
      );
  }
};

interface ServiceVisualProps {
  service: MobileServiceItem;
  className?: string;
}

export const ServiceVisual: React.FC<ServiceVisualProps> = ({
  service,
  className = 'w-full h-28',
}) => {
  const [imgError, setImgError] = useState(false);

  if (service.image && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-[#F2F6FA] ${className}`}>
        <img
          src={service.image}
          alt={service.title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-[#F2F6FA] via-[#E8F1FA] to-[#DCEBFA] flex items-center justify-center p-3 ${className}`}
    >
      <div className="absolute -right-4 -bottom-4 w-20 h-20 rounded-full bg-[#0C74C9]/10" />
      <div className="absolute -left-3 -top-3 w-12 h-12 rounded-full bg-[#FF9800]/15" />
      <div className="relative z-10 flex flex-col items-center gap-1.5">
        <div className="w-14 h-14 rounded-2xl bg-white shadow-xs flex items-center justify-center">
          <CategoryIllustration categoryId={service.categoryId} className="w-10 h-10" />
        </div>
      </div>
    </div>
  );
};
