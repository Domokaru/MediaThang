import React from 'react';
import type { ProviderId } from '../types/provider';

export interface ProviderMetadata {
  id: ProviderId;
  name: string;
  shortName: string;
  androidPackage: string;
  brandAccent: string;
  transportHint: string;
  isLongFormDefault?: boolean;
}

export const ALL_PROVIDERS: ProviderId[] = [
  'youtube_music',
  'youtube',
  'spotify',
  'pandora',
  'amazon_music',
  'tidal',
  'audible',
  'soundcloud',
];

export const PROVIDER_META: Record<ProviderId, ProviderMetadata> = {
  youtube_music: {
    id: 'youtube_music',
    name: 'YouTube Music',
    shortName: 'YT Music',
    androidPackage: 'com.google.android.apps.youtube.music',
    brandAccent: '#FF0033',
    transportHint: 'Audio on Android 14',
  },
  youtube: {
    id: 'youtube',
    name: 'YouTube',
    shortName: 'YouTube',
    androidPackage: 'com.google.android.youtube',
    brandAccent: '#FF0000',
    transportHint: 'Video Playback · Android 14',
    isLongFormDefault: true,
  },
  spotify: {
    id: 'spotify',
    name: 'Spotify',
    shortName: 'Spotify',
    androidPackage: 'com.spotify.music',
    brandAccent: '#1DB954',
    transportHint: 'Spotify Connect',
  },
  pandora: {
    id: 'pandora',
    name: 'Pandora',
    shortName: 'Pandora',
    androidPackage: 'com.pandora.android',
    brandAccent: '#3668FF',
    transportHint: 'Pandora Station · Android 14',
  },
  amazon_music: {
    id: 'amazon_music',
    name: 'Amazon Music',
    shortName: 'Amazon',
    androidPackage: 'com.amazon.mp3',
    brandAccent: '#00A8E1',
    transportHint: 'Amazon Music · Android 14',
  },
  tidal: {
    id: 'tidal',
    name: 'Tidal',
    shortName: 'Tidal',
    androidPackage: 'com.aspiro.tidal',
    brandAccent: '#00E5FF',
    transportHint: 'HiRes FLAC · Android 14',
  },
  audible: {
    id: 'audible',
    name: 'Audible',
    shortName: 'Audible',
    androidPackage: 'com.audible.application',
    brandAccent: '#F7991C',
    transportHint: 'Audiobook · Android 14',
    isLongFormDefault: true,
  },
  soundcloud: {
    id: 'soundcloud',
    name: 'SoundCloud',
    shortName: 'SoundCloud',
    androidPackage: 'com.soundcloud.android',
    brandAccent: '#FF5500',
    transportHint: 'SoundCloud · Android 14',
  },
};

interface ProviderLogoProps {
  provider: ProviderId;
  size?: number;
  className?: string;
}

/**
 * Crisp inline vector app badges for all 8 supported audio & video services.
 * Zero network fetches, zero raster overhead on Car Thing aarch64 Chromium.
 */
export function ProviderLogo({ provider, size = 26, className = '' }: ProviderLogoProps) {
  switch (provider) {
    case 'youtube_music':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          aria-label="YouTube Music"
          className={className}
        >
          <defs>
            <radialGradient id="ytm-bg" cx="35%" cy="28%" r="75%">
              <stop offset="0%" stopColor="#FF1A43" />
              <stop offset="65%" stopColor="#E60026" />
              <stop offset="100%" stopColor="#B8001F" />
            </radialGradient>
          </defs>
          <circle cx="16" cy="16" r="15" fill="url(#ytm-bg)" />
          <circle cx="16" cy="16" r="12.2" stroke="#FFFFFF" strokeOpacity="0.18" strokeWidth="0.9" />
          <circle cx="16" cy="16" r="9.6" stroke="#FFFFFF" strokeWidth="1.95" />
          <path
            d="M13.55 11.45C13.55 10.95 14.1 10.65 14.53 10.9L21.35 15.05C21.77 15.3 21.77 15.92 21.35 16.17L14.53 20.32C14.1 20.57 13.55 20.27 13.55 19.77V11.45Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'youtube':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          aria-label="YouTube"
          className={className}
        >
          <rect x="1.5" y="5.5" width="29" height="21" rx="6.5" fill="#FF0000" />
          <path d="M13.2 11.4L21.4 16L13.2 20.6V11.4Z" fill="#FFFFFF" />
        </svg>
      );

    case 'spotify':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          aria-label="Spotify"
          className={className}
        >
          <circle cx="16" cy="16" r="15" fill="#1DB954" />
          <path
            d="M9.6 12.7C13.7 11.4 18.8 11.6 22.8 13.7"
            stroke="#0B0F17"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M10.7 16.6C14.1 15.6 18.2 15.8 21.4 17.6"
            stroke="#0B0F17"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M11.8 20.2C14.5 19.5 17.6 19.7 20.1 21.1"
            stroke="#0B0F17"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'pandora':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          aria-label="Pandora"
          className={className}
        >
          <rect x="1" y="1" width="30" height="30" rx="8" fill="#224099" />
          <path
            d="M10.5 8.5H17.3C21.3 8.5 23.6 10.8 23.6 14.3C23.6 17.9 21.1 20.2 17.1 20.2H14.5V23.8H10.5V8.5Z"
            fill="#FFFFFF"
          />
          <circle cx="16.8" cy="14.3" r="2.2" fill="#224099" />
        </svg>
      );

    case 'amazon_music':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          aria-label="Amazon Music"
          className={className}
        >
          <rect x="1" y="1" width="30" height="30" rx="8" fill="#0A1A26" stroke="#00A8E1" strokeWidth="1.5" />
          <path
            d="M8.5 17.5V12.5M12.2 18.5V10.5M16 17.5V11.8M19.8 18.5V9.8M23.5 17.2V12.8"
            stroke="#00A8E1"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path
            d="M8.5 21.6C12.8 24.4 19.2 24.4 23.5 21.6"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path
            d="M21.8 20.8L24.2 21.3L23.2 23.6"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'tidal':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          aria-label="Tidal"
          className={className}
        >
          <rect x="1" y="1" width="30" height="30" rx="8" fill="#0B0E14" stroke="#FFFFFF" strokeOpacity="0.25" strokeWidth="1.3" />
          <polygon points="10,10.5 13,13.5 10,16.5 7,13.5" fill="#FFFFFF" />
          <polygon points="16,10.5 19,13.5 16,16.5 13,13.5" fill="#FFFFFF" />
          <polygon points="22,10.5 25,13.5 22,16.5 19,13.5" fill="#FFFFFF" />
          <polygon points="16,16.5 19,19.5 16,22.5 13,19.5" fill="#00E5FF" />
        </svg>
      );

    case 'audible':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          aria-label="Audible"
          className={className}
        >
          <defs>
            <linearGradient id="audible-bg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFAD26" />
              <stop offset="100%" stopColor="#F07800" />
            </linearGradient>
          </defs>
          <rect x="1" y="1" width="30" height="30" rx="8" fill="url(#audible-bg)" />
          {/* Three radiating audiobook sound waves */}
          <path
            d="M11.1 11.2C13.9 8.7 18.1 8.7 20.9 11.2"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeOpacity="0.88"
          />
          <path
            d="M12.7 14.3C14.6 12.6 17.4 12.6 19.3 14.3"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M14.3 17.3C15.3 16.4 16.7 16.4 17.7 17.3"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          {/* Signature Audible open-book chevron wing */}
          <path
            d="M6.8 18.6L16 24.4L25.2 18.6L22.6 17.1L16 21.1L9.4 17.1L6.8 18.6Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'soundcloud':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          aria-label="SoundCloud"
          className={className}
        >
          <rect x="1" y="1" width="30" height="30" rx="8" fill="#FF5500" />
          <path
            d="M7 19.8V16.8M9.5 20.5V15.2M12 20.5V13.6M14.5 20.5V14.2"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M16.5 20.5H23.6C25.1 20.5 26.2 19.4 26.2 18C26.2 16.6 25.1 15.6 23.7 15.6C23.5 13.1 21.4 11.4 18.9 11.4C17.9 11.4 17.1 11.7 16.5 12.2V20.5Z"
            fill="#FFFFFF"
          />
        </svg>
      );
  }
}
