import type { PlatformType } from '../types/cuemark';

interface PlatformIconProps {
  platform: PlatformType;
  className?: string;
}

export function PlatformIcon({ platform, className = 'w-4 h-4' }: PlatformIconProps) {
  switch (platform) {
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="2" y="5" width="20" height="14" rx="4" stroke="currentColor" strokeWidth="1.75" />
          <path d="M10 9.25L15 12L10 14.75V9.25Z" fill="currentColor" />
        </svg>
      );
    case 'vimeo':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.5 9.2C5.9 7.6 8.6 6.2 9.6 8.4C10.5 10.4 10.9 14.6 11.7 14.6C12.7 14.6 15.2 10.8 15.3 9.1C15.4 7.7 14 7.7 13.4 8.2C14.1 6.1 17.8 4.9 19 7.2C20.2 9.4 17.4 14.7 14.2 17.3C11.6 19.4 9.7 19.1 8.8 16.5C7.9 14 7.4 10.8 6.5 10.2C6 9.8 5.2 10.3 4.5 9.2Z"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'twitch':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M5 4H19V14L15 18H11L8 20.5V18H5V4Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path d="M11 8.5V12.5M15 8.5V12.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );
    case 'spotify':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M7.8 10.2C10.6 9.4 13.9 9.7 16.4 11"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <path
            d="M8.5 13.2C10.8 12.6 13.4 12.8 15.5 13.9"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M9.4 16C11.1 15.6 12.9 15.8 14.3 16.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'soundcloud':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M4 13.5V16M6.5 11.5V16M9 10.2V16" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          <path
            d="M11.5 16H18.5C20.1 16 21 15 21 13.7C21 12.3 19.9 11.4 18.6 11.4C18.3 9.2 16.6 7.8 14.5 7.8C13.3 7.8 12.2 8.3 11.5 9.1V16Z"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'dailymotion':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="3" stroke="currentColor" strokeWidth="1.75" />
          <path d="M14.5 8V16M14.5 12.5C13.8 11.2 12.4 10.8 11.2 11.2C9.8 11.6 9 13 9.5 14.5C10 15.9 11.7 16.5 13 15.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.75" />
          <path d="M10.5 9.5L14.5 12L10.5 14.5V9.5Z" fill="currentColor" />
        </svg>
      );
  }
}
