import React from 'react';
import type { AvatarKey } from '../types';

interface AvatarProps {
  avatarKey: AvatarKey;
  alt: string;
  className?: string;
}

const AVATAR_STYLES: Record<Exclude<AvatarKey, 'anon'>, string> = {
  thiri: 'bg-light-primary-container text-light-on-primary-container border-light-primary/25',
  koaung: 'bg-info-container text-on-info-container border-information/25',
  maungmaung: 'bg-warning-container text-on-warning-container border-warning/30',
  hinn: 'bg-light-secondary-container text-light-on-secondary-container border-light-secondary/25',
  maymay: 'bg-success-container text-on-success-container border-success/25',
};

const FALLBACK_INITIALS: Record<Exclude<AvatarKey, 'anon'>, string> = {
  thiri: 'T',
  koaung: 'K',
  maungmaung: 'M',
  hinn: 'H',
  maymay: 'F',
};

function getGraphemes(text: string): string[] {
  const IntlAny = Intl as unknown as {
    Segmenter?: new (
      locales?: string,
      options?: { granularity: 'grapheme' | 'word' | 'sentence' }
    ) => { segment: (input: string) => Iterable<{ segment: string }> };
  };
  if (typeof Intl !== 'undefined' && typeof IntlAny.Segmenter === 'function') {
    const segmenter = new IntlAny.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

function getInitials(name: string, fallbackKey: Exclude<AvatarKey, 'anon'>): string {
  const cleaned = name
    .replace(/\(.*?\)/g, ' ')
    .trim();
  if (!cleaned) return FALLBACK_INITIALS[fallbackKey];

  const isAsciiOnly = /^[\x20-\x7E]+$/.test(cleaned);
  if (isAsciiOnly) {
    const words = cleaned.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return `${words[0][0]}${words[1][0]}`.toUpperCase();
    }
    return words[0].slice(0, 2).toUpperCase();
  }

  // For Burmese or Unicode scripts, pick the first grapheme cluster so combining marks stay intact
  const firstWord = cleaned.split(/\s+/)[0] || cleaned;
  const graphemes = getGraphemes(firstWord);
  return graphemes.slice(0, 1).join('') || FALLBACK_INITIALS[fallbackKey];
}

function getAvatarTextSize(className: string): string {
  if (/\bw-(5|6)\b/.test(className)) return 'text-[10px]';
  if (/\bw-(7|8)\b/.test(className)) return 'text-xs';
  if (/\bw-(9|10)\b/.test(className)) return 'text-sm';
  return 'text-base';
}

export const Avatar: React.FC<AvatarProps> = ({ avatarKey, alt, className = 'w-10 h-10' }) => {
  const textSize = getAvatarTextSize(className);

  if (avatarKey === 'anon') {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`${className} rounded-full bg-light-surface-container text-light-on-surface-variant flex items-center justify-center shrink-0 border border-light-outline-variant select-none`}
      >
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          visibility_off
        </span>
      </div>
    );
  }

  const badgeStyle = AVATAR_STYLES[avatarKey] ?? AVATAR_STYLES.thiri;
  const initials = getInitials(alt, avatarKey in FALLBACK_INITIALS ? avatarKey : 'thiri');

  return (
    <div
      role="img"
      aria-label={alt}
      title={alt}
      className={`${className} ${badgeStyle} ${textSize} rounded-full flex items-center justify-center shrink-0 border font-display font-bold tracking-tight select-none leading-none`}
    >
      {initials}
    </div>
  );
};

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackIcon?: string;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  className = '',
  fallbackIcon = 'image',
}) => {
  const [failed, setFailed] = React.useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`${className} bg-gradient-to-br from-light-primary-container via-light-surface-container to-light-secondary-container flex flex-col items-center justify-center gap-gutter-sm p-gutter-lg text-light-on-surface-variant`}
      >
        <span className="material-symbols-outlined text-headline-lg text-light-primary" aria-hidden="true">
          {fallbackIcon}
        </span>
        <span className="text-label-md text-center">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
