import React from 'react';
import { IMAGES } from '../data/images';
import {
  CATEGORY_LABELS,
  TRANSLATIONS,
  formatDigits,
  formatRelativeTime,
  type Language,
} from '../i18n/translations';
import type {
  AvailabilityStatus,
  FamilyMember,
  ForumCategoryId,
  ForumFeedTab,
  ForumPost,
  ForumSortTab,
  MotherDirectoryItem,
} from '../types';
import { Avatar, ResilientImage } from './Avatar';

const MOM_STATUS_DOT: Record<AvailabilityStatus, string> = {
  available: 'bg-status-green',
  partially: 'bg-status-yellow',
  busy: 'bg-status-red',
  rest: 'bg-status-red',
};

interface CommunityViewProps {
  language: Language;
  posts: ForumPost[];
  otherMoms: MotherDirectoryItem[];
  currentUser: FamilyMember | null;
  activeCategory: ForumCategoryId;
  onCategoryChange: (cat: ForumCategoryId) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onToggleLike: (postId: string) => void;
  onToggleSave: (postId: string) => void;
  onVotePoll: (postId: string, optionId: string) => void;
  onAddComment: (postId: string, text: string) => void;
  onDeletePost: (postId: string) => void;
  isComposerOpen: boolean;
  composerPreset: 'default' | 'photo' | 'poll' | 'anonymous';
  onOpenComposer: (preset?: 'default' | 'photo' | 'poll' | 'anonymous') => void;
  onCloseComposer: () => void;
  onCreatePost: (payload: {
    category: Exclude<ForumCategoryId, 'all'>;
    title: string;
    body: string;
    isAnonymous: boolean;
    image?: string;
    tags?: string[];
    pollOptions?: string[];
  }) => Promise<boolean> | boolean;
  onOpenProfile: () => void;
  onShowToast: (msg: string) => void;
}

const CATEGORIES_META: {
  id: ForumCategoryId;
  icon: string;
  iconClass: string;
}[] = [
  { id: 'all', icon: 'apps', iconClass: 'text-light-primary' },
  { id: 'cooking', icon: 'skillet', iconClass: 'text-light-primary' },
  { id: 'parenting', icon: 'child_care', iconClass: 'text-light-secondary' },
  { id: 'household', icon: 'home_work', iconClass: 'text-light-primary' },
  { id: 'finance', icon: 'savings', iconClass: 'text-warning' },
  { id: 'wellness', icon: 'spa', iconClass: 'text-success' },
  { id: 'business', icon: 'storefront', iconClass: 'text-information' },
];

function isValidHttpsOrAssetUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const CommunityView: React.FC<CommunityViewProps> = ({
  language,
  posts,
  otherMoms,
  currentUser,
  activeCategory,
  onCategoryChange,
  searchQuery,
  onSearchChange,
  onToggleLike,
  onToggleSave,
  onVotePoll,
  onAddComment,
  onDeletePost,
  isComposerOpen,
  composerPreset,
  onOpenComposer,
  onCloseComposer,
  onCreatePost,
  onOpenProfile,
  onShowToast,
}) => {
  const t = TRANSLATIONS[language];

  const [feedTab, setFeedTab] = React.useState<ForumFeedTab>('home');
  const [sortTab, setSortTab] = React.useState<ForumSortTab>('popular');
  const [activeTag, setActiveTag] = React.useState<string | null>(null);
  const [selectedMomId, setSelectedMomId] = React.useState<string | null>(null);
  const [expandedComments, setExpandedComments] = React.useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = React.useState<Record<string, string>>({});
  const [openMenuPostId, setOpenMenuPostId] = React.useState<string | null>(null);

  // Composer modal state
  const [newCategory, setNewCategory] = React.useState<Exclude<ForumCategoryId, 'all'>>('cooking');
  const [newTitle, setNewTitle] = React.useState('');
  const [newBody, setNewBody] = React.useState('');
  const [newTagsInput, setNewTagsInput] = React.useState('');
  const [isAnonymous, setIsAnonymous] = React.useState(false);
  const [includePhoto, setIncludePhoto] = React.useState(false);
  const [selectedPhoto, setSelectedPhoto] = React.useState<string>(IMAGES.chickenCurry);
  const [customPhotoUrl, setCustomPhotoUrl] = React.useState('');
  const [includePoll, setIncludePoll] = React.useState(false);
  const [pollOptions, setPollOptions] = React.useState<string[]>(['', '']);
  const [formError, setFormError] = React.useState('');
  const [publishing, setPublishing] = React.useState(false);

  React.useEffect(() => {
    if (isComposerOpen) {
      setFormError('');
      setIsAnonymous(composerPreset === 'anonymous');
      setIncludePhoto(composerPreset === 'photo');
      setIncludePoll(composerPreset === 'poll');
      if (composerPreset === 'poll') {
        setPollOptions((prev) => (prev.length >= 2 ? prev : ['', '']));
      }
    }
  }, [isComposerOpen, composerPreset]);

  React.useEffect(() => {
    if (!openMenuPostId) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuPostId(null);
    };
    const handleClick = () => setOpenMenuPostId(null);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('click', handleClick);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('click', handleClick);
    };
  }, [openMenuPostId]);

  const otherMomsTitle = language === 'my' ? 'အခြားမိခင်များ' : 'Other Moms';

  const feedTabs: { id: ForumFeedTab; label: string }[] = [
    { id: 'home', label: t.feedHome },
    { id: 'saved', label: t.feedSaved },
    { id: 'my-discussions', label: t.feedMyDiscussions },
    {
      id: 'moms',
      label: `${otherMomsTitle} (${formatDigits(otherMoms.length, language)})`,
    },
  ];

  const getCategoryLabel = (id: ForumCategoryId) =>
    id === 'all' ? t.allLabel : CATEGORY_LABELS[id][language];

  const selectedMom = React.useMemo(
    () => (selectedMomId ? otherMoms.find((m) => m.id === selectedMomId) ?? null : null),
    [otherMoms, selectedMomId]
  );

  const filteredMoms = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return otherMoms;
    return otherMoms.filter(
      (m) => m.name.toLowerCase().includes(q) || m.handle.toLowerCase().includes(q)
    );
  }, [otherMoms, searchQuery]);

  const trendingTags = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of posts) {
      for (const tag of post.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag]) => tag);
  }, [posts]);

  const filteredPosts = React.useMemo(() => {
    let list = [...posts];

    if (feedTab === 'saved') {
      list = list.filter((p) => p.savedByMe);
    } else if (feedTab === 'my-discussions') {
      list = currentUser ? list.filter((p) => p.authorId === currentUser.id) : [];
    }

    if (selectedMomId) {
      list = list.filter((p) => !p.isAnonymous && p.authorId === selectedMomId);
    }

    if (activeCategory !== 'all') {
      list = list.filter((p) => p.category === activeCategory);
    }

    if (activeTag) {
      list = list.filter((p) => p.tags.includes(activeTag));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.body.toLowerCase().includes(q) ||
          p.authorName.toLowerCase().includes(q) ||
          p.authorHandle.toLowerCase().includes(q) ||
          p.categoryLabel.toLowerCase().includes(q) ||
          p.tags.some((tag) => tag.toLowerCase().includes(q)) ||
          p.comments.some((c) => c.text.toLowerCase().includes(q))
      );
    }

    if (sortTab === 'popular') {
      list.sort((a, b) => b.likes - a.likes);
    } else if (sortTab === 'latest') {
      list.sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : NaN;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : NaN;
        if (!Number.isNaN(ta) && !Number.isNaN(tb)) return tb - ta;
        return a.minutesAgo - b.minutesAgo;
      });
    } else if (sortTab === 'unanswered') {
      list = list.filter((p) => p.comments.length === 0);
    }

    return list;
  }, [posts, feedTab, selectedMomId, activeCategory, activeTag, searchQuery, sortTab, currentUser]);

  const handleCopyPostLink = (postId: string) => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#${postId}`;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    onShowToast(
      language === 'my' ? 'လင့်ခ်ကို ကူးယူပြီးပါပြီ။' : 'Discussion link copied.'
    );
  };

  const handlePublish = async () => {
    if (!currentUser && !isAnonymous) {
      setFormError(
        language === 'my'
          ? 'ပရိုဖိုင်တစ်ခု ရွေးချယ်ပါ သို့မဟုတ် အမည်မဖော်ဘဲ တင်ပါ။'
          : 'Select a profile or enable "Post anonymously".'
      );
      return;
    }

    if (!newTitle.trim() || !newBody.trim()) {
      setFormError(
        language === 'my'
          ? 'ခေါင်းစဉ်နှင့် အကြောင်းအရာကို ဖြည့်စွက်ပေးပါ။'
          : 'Please enter both a title and details.'
      );
      return;
    }

    let finalPhoto: string | undefined;
    if (includePhoto) {
      const trimmedUrl = customPhotoUrl.trim();
      if (trimmedUrl) {
        if (!isValidHttpsOrAssetUrl(trimmedUrl)) {
          setFormError(
            language === 'my'
              ? 'ဓာတ်ပုံ URL သည် https:// ဖြင့် စတင်ရပါမည်။'
              : 'Image URL must start with https://'
          );
          return;
        }
        finalPhoto = trimmedUrl;
      } else {
        finalPhoto = selectedPhoto;
      }
    }

    const rawPollOpts = includePoll
      ? pollOptions.map((o) => o.trim()).filter(Boolean)
      : undefined;
    const validPollOpts = rawPollOpts
      ? rawPollOpts.filter((opt, idx, arr) => arr.findIndex((x) => x.toLowerCase() === opt.toLowerCase()) === idx)
      : undefined;

    if (includePoll && (!validPollOpts || validPollOpts.length < 2)) {
      setFormError(
        language === 'my'
          ? 'မဲခွဲမေးခွန်းအတွက် မတူညီသော ရွေးချယ်စရာ အနည်းဆုံး ၂ ခု ထည့်ပါ။'
          : 'Please provide at least 2 distinct poll options.'
      );
      return;
    }

    const parsedTags = newTagsInput
      .split(/[\s,]+/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .map((tag) => (tag.startsWith('#') ? tag : `#${tag}`))
      .slice(0, 6);

    setPublishing(true);
    const ok = await onCreatePost({
      category: newCategory,
      title: newTitle.trim(),
      body: newBody.trim(),
      isAnonymous,
      image: finalPhoto,
      tags: parsedTags,
      pollOptions: validPollOpts,
    });
    setPublishing(false);

    if (ok) {
      setNewTitle('');
      setNewBody('');
      setNewTagsInput('');
      setCustomPhotoUrl('');
      setIsAnonymous(false);
      setIncludePhoto(false);
      setIncludePoll(false);
      setPollOptions(['', '']);
      onCloseComposer();
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 md:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pb-24 md:pb-12">
      {/* Main Feed */}
      <main className="lg:col-span-8 flex flex-col gap-5">
        {/* Prominent Forum Search Bar */}
        <div className="bg-white border border-light-outline-variant rounded-2xl p-3 sm:p-3.5 flex flex-col gap-2">
          <div className="relative flex items-center">
            <span
              className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-3.5 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.forumSearchPlaceholder}
              aria-label={t.forumSearchPlaceholder}
              className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:bg-white focus:outline-none"
            />
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label={t.clearSearchBtn}
                className="absolute right-2.5 p-1 rounded-lg text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            )}
          </div>
          {searchQuery.trim() && (
            <div className="flex items-center justify-between gap-2 px-1 text-label-sm">
              <span className="text-light-on-surface-variant tabular-nums">
                {formatDigits(
                  feedTab === 'moms' ? filteredMoms.length : filteredPosts.length,
                  language
                )}{' '}
                {feedTab === 'moms'
                  ? language === 'my'
                    ? 'ဦး'
                    : 'moms'
                  : t.forumSearchCountSuffix}
              </span>
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="font-label font-semibold text-light-primary hover:underline cursor-pointer"
              >
                {t.clearSearchBtn}
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-light-surface-container border border-light-outline-variant overflow-x-auto max-w-full">
            {feedTabs.map((tab) => {
              const active = feedTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFeedTab(tab.id)}
                  className={`px-3.5 py-1.5 rounded-lg font-label text-label-md whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-light-on-surface font-semibold shadow-xs'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {feedTab === 'moms' ? (
          <section aria-label={otherMomsTitle} className="flex flex-col gap-4">
            {filteredMoms.length === 0 ? (
              <div className="bg-white border border-light-outline-variant rounded-2xl p-10 flex flex-col items-center text-center gap-2.5">
                <span className="material-symbols-outlined text-headline-lg text-light-on-surface-variant">
                  diversity_3
                </span>
                <h3 className="font-title text-title-lg text-light-on-surface">
                  {language === 'my'
                    ? 'အခြားမိခင်များ မရှိသေးပါ'
                    : 'No other mothers have joined yet'}
                </h3>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {filteredMoms.map((mom) => (
                  <article
                    key={mom.id}
                    className="bg-white border border-light-outline-variant rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3 hover:border-light-primary/60 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <Avatar avatarKey={mom.avatarKey} alt={mom.name} className="w-11 h-11" />
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${
                            MOM_STATUS_DOT[mom.availability]
                          }`}
                        />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-title text-title-md text-light-on-surface truncate">
                          {mom.name}
                        </span>
                        <span className="text-label-sm text-light-on-surface-variant truncate tabular-nums">
                          {mom.handle} · {formatDigits(mom.postsCount, language)}{' '}
                          {t.discussionCountSuffix}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMomId(mom.id);
                        setFeedTab('home');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-light-primary-container/70 hover:bg-light-primary-container text-light-on-primary-container font-label text-label-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {language === 'my' ? 'ပို့စ်များ' : 'Posts'}
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
            {/* Mobile Category Strip */}
            <div className="flex lg:hidden items-center gap-2 overflow-x-auto pb-1">
              {CATEGORIES_META.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onCategoryChange(cat.id)}
                  className={`px-3 py-1.5 rounded-xl font-label text-label-md whitespace-nowrap shrink-0 border cursor-pointer transition-colors ${
                    activeCategory === cat.id
                      ? 'bg-light-primary-container text-light-on-primary-container border-light-primary font-semibold'
                      : 'bg-white text-light-on-surface-variant border-light-outline-variant'
                  }`}
                >
                  {getCategoryLabel(cat.id)}
                </button>
              ))}
            </div>

            {/* Quick Post Composer Card */}
            <div className="bg-white border border-light-outline-variant rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5">
              <div className="flex items-center gap-3">
                <Avatar
                  avatarKey={currentUser?.avatarKey ?? 'thiri'}
                  alt={currentUser?.name ?? 'Mother'}
                  className="w-10 h-10"
                />
                <button
                  type="button"
                  onClick={() => onOpenComposer('default')}
                  className="flex-1 text-left px-4 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface-variant hover:bg-light-surface-container transition-colors cursor-pointer"
                >
                  {t.composerTriggerPlaceholder}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => onOpenComposer('photo')}
                  className="inline-flex items-center gap-1.5 text-label-md text-light-on-surface-variant hover:text-light-primary cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md text-light-secondary" aria-hidden="true">
                    image
                  </span>
                  <span>{t.photoBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenComposer('poll')}
                  className="inline-flex items-center gap-1.5 text-label-md text-light-on-surface-variant hover:text-light-primary cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                    poll
                  </span>
                  <span>{t.pollBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenComposer('anonymous')}
                  className="inline-flex items-center gap-1.5 text-label-md text-light-on-surface-variant hover:text-light-primary cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md text-information" aria-hidden="true">
                    visibility_off
                  </span>
                  <span>{t.anonBtn}</span>
                </button>
              </div>
            </div>

            {/* Active Mother Filter Banner */}
            {selectedMom && (
              <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-light-primary-container text-light-on-primary-container">
                <span className="font-label text-label-md">
                  {language === 'my' ? 'မိခင်:' : 'Mother:'}{' '}
                  <strong>{selectedMom.name}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedMomId(null)}
                  className="font-label text-label-md underline cursor-pointer"
                >
                  {t.showAllBtn}
                </button>
              </div>
            )}

            {/* Active Tag Banner */}
            {activeTag && (
              <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-light-secondary-container text-light-on-secondary-container">
                <span className="font-label text-label-md">
                  {t.filteredByTag} <strong>{activeTag}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTag(null)}
                  className="font-label text-label-md underline cursor-pointer"
                >
                  {t.showAllBtn}
                </button>
              </div>
            )}

            {/* Sort Tabs */}
            <div
              role="tablist"
              aria-label="Sort discussions"
              className="flex items-center gap-6 border-b border-light-outline-variant px-1"
            >
              {[
                { id: 'popular' as const, label: t.sortPopular },
                { id: 'latest' as const, label: t.sortLatest },
                { id: 'unanswered' as const, label: t.sortUnanswered },
              ].map((tab) => {
                const selected = sortTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setSortTab(tab.id)}
                    className={`pb-2.5 border-b-2 font-label text-label-lg whitespace-nowrap transition-colors cursor-pointer ${
                      selected
                        ? 'border-light-primary text-light-primary font-semibold'
                        : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Empty State */}
            {filteredPosts.length === 0 && (
              <div className="bg-white border border-light-outline-variant rounded-2xl p-10 flex flex-col items-center text-center gap-3">
                <span className="material-symbols-outlined text-headline-lg text-light-on-surface-variant">
                  forum
                </span>
                <h3 className="font-title text-title-lg text-light-on-surface">{t.emptyPostsTitle}</h3>
                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFeedTab('home');
                      setSortTab('popular');
                      onCategoryChange('all');
                      setActiveTag(null);
                      setSelectedMomId(null);
                      onSearchChange('');
                    }}
                    className="px-4 py-2 rounded-xl border border-light-outline-variant text-light-on-surface font-label text-label-md cursor-pointer"
                  >
                    {t.resetFiltersBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenComposer('default')}
                    className="px-4 py-2 rounded-xl bg-saffron text-on-saffron font-label text-label-md font-semibold cursor-pointer"
                  >
                    {t.createFirstPost}
                  </button>
                </div>
              </div>
            )}

            {/* Discussion Cards */}
            {filteredPosts.map((post) => {
          const commentsOpen = Boolean(expandedComments[post.id]);
          const commentDraft = commentDrafts[post.id] ?? '';

          return (
            <article
              key={post.id}
              className="bg-white border border-light-outline-variant rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5"
            >
              <header className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <Avatar
                    avatarKey={post.isAnonymous ? 'anon' : post.avatarKey}
                    alt={post.authorName}
                    className="w-10 h-10"
                  />
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-label text-label-lg text-light-on-surface font-semibold truncate">
                        {post.authorName}
                      </span>
                      {!post.isAnonymous && (
                        <span className="text-label-md text-light-on-surface-variant truncate">
                          {post.authorHandle}
                        </span>
                      )}
                    </div>
                    <span className="text-label-sm text-light-on-surface-variant">
                      {CATEGORY_LABELS[post.category]?.[language] ?? post.categoryLabel} ·{' '}
                      {formatRelativeTime(post.createdAt, post.timeLabel, language, post.minutesAgo)}
                      {post.isAnonymous ? ` · ${t.anonBtn}` : ''}
                    </span>
                  </div>
                </div>

                <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    aria-label="More options"
                    onClick={() =>
                      setOpenMenuPostId((prev) => (prev === post.id ? null : post.id))
                    }
                    className="p-1.5 rounded-xl text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      more_horiz
                    </span>
                  </button>
                  {openMenuPostId === post.id && (
                    <div className="absolute right-0 top-9 z-20 w-48 bg-white border border-light-outline-variant rounded-xl shadow-md py-1 flex flex-col">
                      <button
                        type="button"
                        onClick={() => {
                          onToggleSave(post.id);
                          setOpenMenuPostId(null);
                        }}
                        className="px-3.5 py-2 text-left text-label-md text-light-on-surface hover:bg-light-surface-container cursor-pointer"
                      >
                        {post.savedByMe ? t.unsavePost : t.savePost}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleCopyPostLink(post.id);
                          setOpenMenuPostId(null);
                        }}
                        className="px-3.5 py-2 text-left text-label-md text-light-on-surface hover:bg-light-surface-container cursor-pointer"
                      >
                        {t.copyLink}
                      </button>
                      {currentUser && post.authorId === currentUser.id && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeletePost(post.id);
                            setOpenMenuPostId(null);
                          }}
                          className="px-3.5 py-2 text-left text-label-md text-error hover:bg-error/10 cursor-pointer"
                        >
                          {t.deletePost}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </header>

              <div className="flex flex-col gap-2.5">
                <h3 className="font-display text-title-lg text-light-on-surface leading-snug">
                  {post.title}
                </h3>
                <p className="text-body-md text-light-on-surface-variant leading-relaxed">
                  {post.body}
                </p>

                {post.tags.length > 0 && (
                  <div className="flex flex-wrap gap-2.5 pt-0.5">
                    {post.tags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setActiveTag(tag)}
                        className="text-label-md text-light-primary hover:underline cursor-pointer"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                )}

                {post.image && (
                  <div className="rounded-xl overflow-hidden border border-light-outline-variant mt-1">
                    <ResilientImage
                      src={post.image}
                      alt={post.imageAlt ?? post.title}
                      className="w-full h-56 object-cover"
                      fallbackIcon="skillet"
                    />
                  </div>
                )}

                {post.poll && post.poll.options.length > 0 && (
                  <div className="flex flex-col gap-2 pt-1">
                    {post.poll.options.map((opt) => {
                      const totalVotes = Math.max(
                        post.poll?.totalVotes ?? 0,
                        post.poll?.options.reduce((sum, item) => sum + (Number(item.votes) || 0), 0) ?? 0
                      );
                      const votes = Number(opt.votes) || 0;
                      const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
                      const isVoted = post.poll?.votedOptionId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onVotePoll(post.id, opt.id)}
                          aria-pressed={isVoted}
                          className={`relative overflow-hidden text-left px-4 py-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                            isVoted
                              ? 'border-light-primary bg-light-primary-container/50'
                              : 'border-light-outline-variant bg-light-surface-container-low hover:border-light-primary'
                          }`}
                        >
                          <div
                            className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                              isVoted ? 'bg-light-primary/18' : 'bg-light-primary/10'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                          <span className="relative z-10 inline-flex items-center gap-2 font-label text-label-md text-light-on-surface">
                            {isVoted && (
                              <span
                                className="material-symbols-outlined text-[16px] text-light-primary shrink-0"
                                aria-hidden="true"
                              >
                                check_circle
                              </span>
                            )}
                            <span>{opt.label}</span>
                          </span>
                          <span
                            className={`relative z-10 font-label text-label-md tabular-nums shrink-0 ${
                              isVoted ? 'text-light-primary font-semibold' : 'text-light-on-surface-variant'
                            }`}
                          >
                            {formatDigits(votes, language)} · {formatDigits(pct, language)}%
                          </span>
                        </button>
                      );
                    })}
                    <span className="text-label-sm text-light-on-surface-variant tabular-nums">
                      {t.totalVotesPrefix}{' '}
                      {formatDigits(
                        Math.max(
                          post.poll.totalVotes,
                          post.poll.options.reduce((sum, item) => sum + (Number(item.votes) || 0), 0)
                        ),
                        language
                      )}{' '}
                      {t.totalVotesSuffix}
                    </span>
                  </div>
                )}
              </div>

              <footer className="flex items-center justify-between pt-3 border-t border-light-outline-variant">
                <div className="flex items-center gap-5">
                  <button
                    type="button"
                    onClick={() => onToggleLike(post.id)}
                    className={`inline-flex items-center gap-1.5 text-label-md transition-colors cursor-pointer ${
                      post.likedByMe
                        ? 'text-light-primary font-semibold'
                        : 'text-light-on-surface-variant hover:text-light-primary'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-title-md ${
                        post.likedByMe ? 'material-symbols-filled' : ''
                      }`}
                      aria-hidden="true"
                    >
                      favorite
                    </span>
                    <span className="tabular-nums">{formatDigits(post.likes, language)}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedComments((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                    }
                    className="inline-flex items-center gap-1.5 text-label-md text-light-on-surface-variant hover:text-light-primary cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      chat_bubble
                    </span>
                    <span className="tabular-nums">
                      {formatDigits(post.comments.length, language)} {t.commentsWord}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label={post.savedByMe ? t.unsavePost : t.savePost}
                    onClick={() => onToggleSave(post.id)}
                    className={`cursor-pointer transition-colors ${
                      post.savedByMe
                        ? 'text-light-primary'
                        : 'text-light-on-surface-variant hover:text-light-primary'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-title-md ${
                        post.savedByMe ? 'material-symbols-filled' : ''
                      }`}
                      aria-hidden="true"
                    >
                      bookmark
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={t.copyLink}
                    onClick={() => handleCopyPostLink(post.id)}
                    className="text-light-on-surface-variant hover:text-light-primary cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      share
                    </span>
                  </button>
                </div>
              </footer>

              {commentsOpen && (
                <div className="pt-3 border-t border-light-outline-variant flex flex-col gap-3">
                  {post.comments.length === 0 ? (
                    <p className="text-body-md text-light-on-surface-variant">{t.beFirstComment}</p>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {post.comments.map((c) => (
                        <div
                          key={c.id}
                          className="p-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant flex items-start gap-2.5"
                        >
                          <Avatar avatarKey={c.avatarKey} alt={c.authorName} className="w-8 h-8" />
                          <div className="flex flex-col gap-0.5 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-label text-label-md text-light-on-surface font-semibold">
                                {c.authorName}
                              </span>
                              <span className="text-label-sm text-light-on-surface-variant">
                                {formatRelativeTime(c.createdAt, c.timeLabel, language)}
                              </span>
                            </div>
                            <p className="text-body-md text-light-on-surface">{c.text}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {!currentUser ? (
                    <button
                      type="button"
                      onClick={onOpenProfile}
                      className="self-start px-3.5 py-2 rounded-xl bg-light-secondary-container text-light-on-secondary-container font-label text-label-md cursor-pointer"
                    >
                      {t.commentNeedProfile}
                    </button>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!commentDraft.trim()) return;
                        onAddComment(post.id, commentDraft.trim());
                        setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={commentDraft}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        placeholder={t.commentPlaceholder}
                        className="min-w-0 flex-1 px-3.5 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-90 cursor-pointer shrink-0"
                      >
                        {t.sendBtn}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </article>
          );
        })}
          </>
        )}
      </main>

      {/* Clean Right Sidebar (Other Moms, Categories, Trending Topics) */}
      <aside className="hidden lg:flex lg:col-span-4 flex-col gap-5 sticky top-20">
        <section className="bg-white border border-light-outline-variant rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-title-md text-light-on-surface">{otherMomsTitle}</h2>
            {otherMoms.length > 0 && (
              <button
                type="button"
                onClick={() => setFeedTab('moms')}
                className="text-label-sm font-label font-semibold text-light-primary hover:underline cursor-pointer"
              >
                {t.allLabel} ({formatDigits(otherMoms.length, language)})
              </button>
            )}
          </div>
          {otherMoms.length === 0 ? (
            <p className="text-body-sm text-light-on-surface-variant">
              {language === 'my' ? 'အခြားမိခင်များ မရှိသေးပါ' : 'No other mothers yet'}
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {otherMoms.slice(0, 5).map((mom) => {
                const isSelected = selectedMomId === mom.id && feedTab !== 'moms';
                return (
                  <button
                    key={mom.id}
                    type="button"
                    onClick={() => {
                      setSelectedMomId((prev) => (prev === mom.id ? null : mom.id));
                      setFeedTab('home');
                    }}
                    className={`flex items-center justify-between gap-2.5 p-2 rounded-xl text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-light-primary-container text-light-on-primary-container'
                        : 'hover:bg-light-surface-container-low'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative shrink-0">
                        <Avatar avatarKey={mom.avatarKey} alt={mom.name} className="w-8 h-8" />
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                            MOM_STATUS_DOT[mom.availability]
                          }`}
                        />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-label-md font-semibold text-light-on-surface truncate">
                          {mom.name}
                        </span>
                        <span className="text-[11px] text-light-on-surface-variant truncate">
                          {mom.handle}
                        </span>
                      </div>
                    </div>
                    <span className="text-label-sm text-light-on-surface-variant tabular-nums shrink-0">
                      {formatDigits(mom.postsCount, language)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="bg-white border border-light-outline-variant rounded-2xl p-5 flex flex-col gap-3">
          <h2 className="font-display text-title-md text-light-on-surface">{t.categoriesHeading}</h2>
          <div className="flex flex-col gap-1">
            {CATEGORIES_META.map((cat) => {
              const active = activeCategory === cat.id;
              const catCount =
                cat.id === 'all'
                  ? posts.length
                  : posts.filter((p) => p.category === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onCategoryChange(cat.id)}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl font-label text-label-md text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-light-primary-container text-light-on-primary-container font-semibold'
                      : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <span className={`material-symbols-outlined text-title-md ${cat.iconClass}`} aria-hidden="true">
                      {cat.icon}
                    </span>
                    <span>{getCategoryLabel(cat.id)}</span>
                  </span>
                  <span className="text-label-sm tabular-nums opacity-80">
                    {formatDigits(catCount, language)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {trendingTags.length > 0 && (
          <section className="bg-white border border-light-outline-variant rounded-2xl p-5 flex flex-col gap-3">
            <h2 className="font-display text-title-md text-light-on-surface">{t.trendingTagsTitle}</h2>
            <div className="flex flex-wrap gap-2">
              {trendingTags.map((tag) => {
                const selected = activeTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setActiveTag((prev) => (prev === tag ? null : tag))}
                    className={`px-3 py-1 rounded-xl font-label text-label-md transition-colors cursor-pointer border ${
                      selected
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:border-light-primary'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </section>
        )}

      </aside>

      {/* Post Composer Modal */}
      {isComposerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="composer-modal-title"
          className="fixed inset-0 z-50 bg-light-on-surface/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        >
          <div className="bg-white border border-light-outline-variant rounded-2xl max-w-xl w-full p-5 sm:p-6 flex flex-col gap-5 shadow-lg max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-light-outline-variant">
              <h2
                id="composer-modal-title"
                className="font-display text-headline-sm text-light-on-surface"
              >
                {t.composerModalTitle}
              </h2>
              <button
                type="button"
                onClick={onCloseComposer}
                aria-label="Close"
                className="p-1.5 rounded-xl text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {!currentUser && (
              <div className="p-3.5 rounded-xl bg-warning-container text-on-warning-container flex items-center justify-between gap-2">
                <span className="text-label-md">{t.composerNoUserAlert}</span>
                <button
                  type="button"
                  onClick={() => {
                    onCloseComposer();
                    onOpenProfile();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white text-light-on-surface font-label text-label-md shrink-0 cursor-pointer"
                >
                  {t.addAccountBtn}
                </button>
              </div>
            )}

            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  {t.selectCategory}
                </span>
                <select
                  value={newCategory}
                  onChange={(e) =>
                    setNewCategory(e.target.value as Exclude<ForumCategoryId, 'all'>)
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface"
                >
                  {(Object.keys(CATEGORY_LABELS) as Exclude<ForumCategoryId, 'all'>[]).map((key) => (
                    <option key={key} value={key}>
                      {CATEGORY_LABELS[key][language]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  {t.titleLabel}
                </span>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={t.titlePlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  {t.bodyLabel}
                </span>
                <textarea
                  rows={4}
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  placeholder={t.bodyPlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">
                  {t.tagsLabel}
                </span>
                <input
                  type="text"
                  value={newTagsInput}
                  onChange={(e) => setNewTagsInput(e.target.value)}
                  placeholder={t.tagsPlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface"
                />
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setIncludePhoto((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-label text-label-md cursor-pointer ${
                    includePhoto
                      ? 'bg-light-secondary-container text-light-on-secondary-container border-light-secondary'
                      : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-title-md">image</span>
                  {t.addPhotoToggle}
                </button>
                <button
                  type="button"
                  onClick={() => setIncludePoll((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-label text-label-md cursor-pointer ${
                    includePoll
                      ? 'bg-light-primary-container text-light-on-primary-container border-light-primary'
                      : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-title-md">poll</span>
                  {t.addPollToggle}
                </button>
              </div>

              {includePhoto && (
                <div className="p-3.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    {t.choosePhotoLabel}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { src: IMAGES.chickenCurry, label: language === 'my' ? 'ဟင်းလျာ' : 'Curry' },
                      { src: IMAGES.fatherDaughter, label: language === 'my' ? 'မီးဖိုချောင်' : 'Kitchen' },
                      { src: IMAGES.heroFamily, label: language === 'my' ? 'မိသားစု' : 'Family' },
                    ].map((opt) => (
                      <button
                        key={opt.src}
                        type="button"
                        onClick={() => {
                          setSelectedPhoto(opt.src);
                          setCustomPhotoUrl('');
                        }}
                        className={`rounded-xl overflow-hidden border-2 cursor-pointer ${
                          selectedPhoto === opt.src && !customPhotoUrl.trim()
                            ? 'border-light-primary'
                            : 'border-light-outline-variant'
                        }`}
                      >
                        <img src={opt.src} alt={opt.label} className="w-full h-16 object-cover" />
                      </button>
                    ))}
                  </div>
                  <label className="flex flex-col gap-1 pt-1">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      {t.customImageUrlLabel}
                    </span>
                    <input
                      type="url"
                      value={customPhotoUrl}
                      onChange={(e) => setCustomPhotoUrl(e.target.value)}
                      placeholder="https://example.com/photo.jpg"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-light-outline-variant text-body-md"
                    />
                  </label>
                </div>
              )}

              {includePoll && (
                <div className="p-3.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-light-on-surface">
                      {t.pollOptionsLabel}
                    </span>
                    {pollOptions.length < 4 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions((prev) => [...prev, ''])}
                        className="text-label-sm font-label font-semibold text-light-primary hover:underline cursor-pointer"
                      >
                        + {language === 'my' ? 'ရွေးချယ်စရာ ထပ်ထည့်' : 'Add option'}
                      </button>
                    )}
                  </div>
                  {pollOptions.map((optVal, idx) => (
                    <div key={`poll-opt-${idx}`} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={optVal}
                        onChange={(e) =>
                          setPollOptions((prev) =>
                            prev.map((item, i) => (i === idx ? e.target.value : item))
                          )
                        }
                        placeholder={
                          idx === 0
                            ? t.pollOpt1Placeholder
                            : idx === 1
                            ? t.pollOpt2Placeholder
                            : language === 'my'
                            ? `ရွေးချယ်စရာ ${formatDigits(idx + 1, language)}`
                            : `Option ${idx + 1}`
                        }
                        className="min-w-0 flex-1 px-3 py-2 rounded-xl bg-white border border-light-outline-variant text-body-md"
                      />
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove poll option"
                          className="p-1.5 rounded-lg text-light-on-surface-variant hover:text-error cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-title-md">close</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <label className="flex items-center justify-between p-3.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant cursor-pointer">
                <span className="font-label text-label-md text-light-on-surface">
                  {t.postAnonymouslyToggle}
                </span>
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="rounded-sm text-light-primary focus:ring-light-primary"
                />
              </label>

              {formError && (
                <p className="text-label-md text-error bg-error-container px-3.5 py-2.5 rounded-xl">
                  {formError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={onCloseComposer}
                className="px-4 py-2 rounded-xl border border-light-outline-variant text-light-on-surface font-label text-label-md cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublish()}
                className="px-5 py-2 rounded-xl bg-saffron hover:bg-saffron-hover text-on-saffron font-label text-label-md font-semibold disabled:opacity-60 cursor-pointer"
              >
                {publishing ? t.savingBtn : t.publishBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
