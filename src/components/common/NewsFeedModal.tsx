import {
  ChevronDown,
  ChevronUp,
  Eye,
  MessageCircle,
  MessageSquare,
  Newspaper,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import type {
  CommunityBoardPost,
  CommunityBoardTag,
  NewsHeroVisualMeta,
  SeasonNewsFeedState,
  SeasonNewsItem,
} from '../../types/dynasty';
import type { ManagerAvatarConfig } from '../../types/game';
import { InfoHelpButton } from './InfoHelpButton';
import { NewsHeroVisualSvg } from './NewsHeroVisualSvg';

interface NewsFeedModalProps {
  open: boolean;
  feed: SeasonNewsFeedState | undefined;
  clubName: string;
  managerAvatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  onClose: () => void;
  onMarkRead: () => void;
}

type NewsModalTab = 'news' | 'community';

const CATEGORY_BADGE = {
  transfer_spoiler: {
    label: '이적·빅딜 속보',
    cls: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
  },
  training: {
    label: '훈련장·각성',
    cls: 'border-violet-400/50 bg-violet-500/15 text-violet-200',
  },
  tactics: {
    label: '빅매치·전술',
    cls: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
  },
  media: {
    label: '현지 매체 속보',
    cls: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
  },
  community: {
    label: '팬 여론',
    cls: 'border-rose-400/45 bg-rose-500/15 text-rose-200',
  },
} as const;

const BOARD_TAG_STYLE: Record<CommunityBoardTag, string> = {
  개념글: 'border-amber-400/55 bg-amber-500/15 text-amber-200',
  갈드컵: 'border-rose-400/55 bg-rose-500/15 text-rose-200',
  속보: 'border-orange-400/55 bg-orange-500/15 text-orange-200',
  이적루머: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200',
  실시간: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
  경기후기: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
};

function buildFallbackHeroVisual(
  item: SeasonNewsItem,
  clubName: string,
): NewsHeroVisualMeta {
  if (item.visualMeta) return item.visualMeta;
  const h = item.headline;
  const seed = item.id || h;
  if (/친정팀|배신|라이벌행|충격 이적/.test(h)) {
    return {
      kind: 'rival_betrayal',
      leftLabel: clubName,
      rightLabel: 'RIVAL',
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'SHOCK RIVAL MOVE',
    };
  }
  if (/하이재킹|쟁탈전|입찰/.test(h)) {
    return {
      kind: 'transfer_war_hijack',
      leftLabel: clubName,
      rightLabel: 'BIG CLUB',
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'BIDDING WAR',
    };
  }
  if (/계약 만료|재계약|협상/.test(h)) {
    return {
      kind: 'fa_contract_drama',
      leftLabel: clubName,
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'CONTRACT DRAMA',
    };
  }
  if (/보스만|바이아웃|자유계약/.test(h)) {
    return {
      kind: 'summer_bosman',
      leftLabel: clubName,
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'SUMMER MARKET',
    };
  }
  if (/극장골|90\+|역전승/.test(h)) {
    return {
      kind: 'dramatic_comeback',
      leftLabel: clubName,
      rightLabel: 'RIVAL',
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'LATE WINNER',
    };
  }
  if (/트레블|우승|빅이어|퍼레이드/.test(h)) {
    return {
      kind: 'title_parade',
      leftLabel: clubName,
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'CHAMPIONS',
    };
  }
  if (/은퇴|라스트 댄스|작별|고별/.test(h)) {
    return {
      kind: 'veteran_farewell',
      playerName: item.spoilerTag ?? clubName,
      playerSeed: seed,
      playerAge: 36,
      leftLabel: clubName,
      badgeText: item.spoilerTag ?? 'LAST DANCE',
    };
  }
  if (item.category === 'transfer_spoiler' || /이적|빅딜|NFS|영입/.test(h)) {
    return {
      kind: 'transfer_here_we_go',
      leftLabel: 'MARKET',
      rightLabel: clubName,
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'HERE WE GO',
    };
  }
  if (/부상|이탈|메디컬|병동|진단/.test(h)) {
    return {
      kind: 'medical_injury_blow',
      leftLabel: clubName,
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'MEDICAL REPORT',
    };
  }
  if (/해트트릭|폭주|화력쇼|멀티골/.test(h)) {
    return {
      kind: 'hattrick_blitz',
      leftLabel: clubName,
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'GOAL BLITZ',
    };
  }
  if (/선방|클린시트|무실점|수문장|거미손/.test(h)) {
    return {
      kind: 'gk_heroics',
      leftLabel: clubName,
      playerSeed: seed,
      playerPosition: 'GK',
      badgeText: item.spoilerTag ?? 'CLEAN SHEET',
    };
  }
  if (/자이언트|이변|업셋|돌풍/.test(h)) {
    return {
      kind: 'cup_giant_killing',
      leftLabel: clubName,
      rightLabel: 'GIANT',
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'GIANT KILLING',
    };
  }
  if (/매직넘버|선두 탈환|승점 차|독주/.test(h)) {
    return {
      kind: 'title_race_magic',
      leftLabel: clubName,
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'TITLE RACE',
    };
  }
  if (/유스|아카데미|초신성|데뷔|성골/.test(h)) {
    return {
      kind: 'youth_debut_tunnel',
      leftLabel: clubName,
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'ACADEMY DEBUT',
    };
  }
  if (/UCL|챔피언스리그|별들의 전쟁|토너먼트/.test(h)) {
    return {
      kind: 'ucl_knockout_night',
      leftLabel: clubName,
      rightLabel: 'EUROPE',
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'UCL NIGHT',
    };
  }
  if (/더비|강호 격돌|승점 6점|빅매치|결승/.test(h)) {
    return {
      kind: 'derby_clash',
      leftLabel: clubName,
      rightLabel: 'RIVAL',
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'BIG CLASH',
    };
  }
  if (/스폰서|매출|상업|비즈니스|계약 성사/.test(h)) {
    return {
      kind: 'commercial_deal',
      leftLabel: clubName,
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'COMMERCIAL DEAL',
    };
  }
  if (/매진|암표|직관|관중석 열광/.test(h)) {
    return {
      kind: 'stadium_sellout',
      leftLabel: clubName,
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'SOLD OUT',
    };
  }
  if (/패턴|노출|전술 논란|카운터/.test(h)) {
    return {
      kind: 'tactical_pressure',
      leftLabel: clubName,
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'TACTICAL PRESSURE',
    };
  }
  if (/충격패|덜미|패배|침묵|위기/.test(h)) {
    return {
      kind: 'crisis_press',
      leftLabel: clubName,
      rightLabel: 'RIVAL',
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'PRESSURE ON',
    };
  }
  if (item.category === 'training' || /각성|꿈틀|훈련장/.test(h)) {
    return {
      kind: 'training_awakening',
      leftLabel: clubName,
      playerSeed: seed,
      badgeText: item.spoilerTag ?? '⚡ TRAINING REPORT',
    };
  }
  if (/득점왕|골든부츠|발롱|평점|시상식/.test(h)) {
    return {
      kind: 'awards_gala',
      leftLabel: clubName,
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'AWARDS GALA',
    };
  }
  if (item.category === 'tactics' || /대파|완승|제압|승리|전술/.test(h)) {
    return {
      kind: 'tactical_bigmatch',
      leftLabel: clubName,
      rightLabel: 'RIVAL',
      playerSeed: seed,
      badgeText: item.spoilerTag ?? 'TACTICAL BRIEF',
    };
  }
  return {
    kind: 'wonderkid_rising',
    leftLabel: clubName,
    playerSeed: seed,
    badgeText: item.spoilerTag ?? 'BREAKING NEWS',
  };
}

const NEWS_MODAL_TABS: readonly NewsModalTab[] = ['news', 'community'];

export function NewsFeedPanel({
  feed,
  clubName,
  managerAvatar,
  clubPrimaryColor,
  clubSecondaryColor,
  onMarkRead,
  onEscape,
  embedded = false,
}: {
  feed: SeasonNewsFeedState | undefined;
  clubName: string;
  managerAvatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  onMarkRead?: () => void;
  onEscape?: () => void;
  embedded?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<NewsModalTab>('news');
  const [expandedNewsIds, setExpandedNewsIds] = useState<Record<string, boolean>>({});
  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (onMarkRead && (feed?.unreadCount ?? 0) > 0) {
      onMarkRead();
    }
  }, [feed?.unreadCount, onMarkRead]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  const swipeHandlers = useTabSwipeAndKeys({
    tabs: NEWS_MODAL_TABS,
    activeTab,
    onChangeTab: setActiveTab,
    isModal: !embedded,
    keysEnabled: !embedded,
    swipeEnabled: !embedded,
    containerRef: panelRef,
    scrollContainerRef: scrollRef,
    onEscape: !embedded ? onEscape : undefined,
  });

  const { headlineItem, otherNewsItems, communityPosts } = useMemo(() => {
    const rawItems = feed?.items ?? [];
    const newsOnly = rawItems.filter((it) => it.category !== 'community');
    const latestRound = newsOnly.reduce((max, it) => Math.max(max, it.round), 0);

    const sortedNews = [...newsOnly].sort((a, b) => {
      const aLatest = a.round === latestRound ? 1 : 0;
      const bLatest = b.round === latestRound ? 1 : 0;
      if (aLatest !== bLatest) return bLatest - aLatest;
      const pDiff = (b.priority ?? 50) - (a.priority ?? 50);
      if (pDiff !== 0) return pDiff;
      return b.round - a.round;
    });

    const top = sortedNews[0] ?? null;
    const rest = sortedNews.slice(1);

    const posts: CommunityBoardPost[] =
      feed?.communityPosts && feed.communityPosts.length > 0
        ? feed.communityPosts
        : rawItems
            .filter((it) => it.category === 'community')
            .map((it, idx) => ({
              id: it.id,
              round: it.round,
              competition: it.competition,
              boardTag: '실시간' as const,
              title: it.headline.replace(/^💬\s*/, ''),
              author: it.comments?.[0]?.author ?? '에펨코_해축러',
              body: it.body,
              views: 2100 + idx * 430,
              upvotes: 120 + idx * 25,
              downvotes: 12,
              comments: it.comments ?? [],
            }));

    return {
      headlineItem: top,
      otherNewsItems: rest,
      communityPosts: posts,
    };
  }, [feed]);

  const toggleExpand = (id: string) => {
    setExpandedNewsIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const formatRoundBadge = (round: number, competition: string) => {
    if (round >= 99) return '시즌 최종 결산';
    if (round === 98) return '리그 결산';
    if (competition === 'offseason') return '오프시즌';
    if (competition === 'ucl') return `UCL ${round}R`;
    return `${round}R`;
  };

  return (
    <div
      ref={panelRef}
      {...swipeHandlers}
      className={
        embedded
          ? 'rounded-lg border border-line bg-panel overflow-hidden'
          : 'flex flex-1 min-h-0 flex-col'
      }
    >
      {/* Clean 2-Tab Bar: 주요 뉴스 | 해축 커뮤 */}
      <div className="grid shrink-0 grid-cols-2 gap-1.5 border-b border-line px-4 py-2">
        <button
          type="button"
          onClick={() => setActiveTab('news')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-extrabold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
            activeTab === 'news'
              ? 'border-amber-400/60 bg-amber-500/12 text-amber-200'
              : 'border-line text-slate-400 hover:bg-hover hover:text-slate-200'
          }`}
        >
          <Newspaper className="w-3.5 h-3.5 shrink-0" />
          <span>주요 뉴스</span>
          <span className="rounded bg-slate-400/10 px-1.5 py-px text-[10px] font-bold tabular-nums text-slate-300">
            {(headlineItem ? 1 : 0) + otherNewsItems.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('community')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-extrabold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
            activeTab === 'community'
              ? 'border-rose-400/60 bg-rose-500/12 text-rose-200'
              : 'border-line text-slate-400 hover:bg-hover hover:text-slate-200'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
          <span>해축 커뮤</span>
          <span className="rounded bg-rose-500/20 px-1.5 py-px text-[10px] font-bold tabular-nums text-rose-200">
            HOT {communityPosts.length}
          </span>
        </button>
      </div>

      {/* Body */}
      <div
        ref={scrollRef}
        data-swipe-body
        className={
          embedded
            ? 'p-4 space-y-4 break-keep'
            : 'modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-4 break-keep'
        }
      >
        {activeTab === 'news' ? (
          !headlineItem ? (
            <div className="empty-state py-8">
              첫 경기를 치르면 최상단 도트 톱 뉴스와 현지 매체 속보 · 이적/훈련장 스포일러가 업데이트됩니다.
            </div>
          ) : (
            <>
              {/* ═══ TOP FEATURED HEADLINE CARD (Illustrated + Comments) ═══ */}
              {(() => {
                const heroMeta = buildFallbackHeroVisual(headlineItem, clubName);
                const isRivalShock = heroMeta.kind === 'rival_betrayal';
                return (
              <article
                className={`overflow-hidden rounded-lg border bg-raised ${
                  isRivalShock ? 'border-rose-500/60' : 'border-amber-400/40'
                }`}
              >
                {/* Pixel-Art Visual Banner */}
                <div className="relative border-b border-line">
                  <NewsHeroVisualSvg
                    meta={heroMeta}
                    managerAvatar={managerAvatar}
                    clubPrimaryColor={clubPrimaryColor}
                    clubSecondaryColor={clubSecondaryColor}
                  />
                  <div className="pointer-events-none absolute top-2 left-2.5 right-2.5 flex items-center justify-between gap-1.5">
                    {isRivalShock && (
                      <span className="rounded border border-rose-400/60 bg-canvas/85 px-1.5 py-0.5 text-[10px] font-black text-rose-200 whitespace-nowrap">
                        ⚡ SHOCK RIVAL MOVE
                      </span>
                    )}
                    <span className="ml-auto rounded border border-line-strong bg-canvas/85 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-200 whitespace-nowrap">
                      {formatRoundBadge(headlineItem.round, headlineItem.competition)}
                    </span>
                  </div>
                </div>

                  {/* Headline Text + Spoiler + Article Comments */}
                  <div className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                      <span
                        className={`rounded border px-1.5 py-px font-extrabold whitespace-nowrap ${CATEGORY_BADGE[headlineItem.category].cls}`}
                      >
                        {CATEGORY_BADGE[headlineItem.category].label}
                      </span>
                      <span className="min-w-0 truncate font-bold text-slate-400">
                        {headlineItem.sourceLabel}
                      </span>
                    </div>

                    <h3 className="text-sm sm:text-base font-black text-white leading-snug">
                      {headlineItem.headline}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {headlineItem.body}
                    </p>

                    {headlineItem.spoilerTag && (
                      <div>
                        <span className="hud-chip border-emerald-500/40 bg-emerald-500/12 text-emerald-300">{headlineItem.spoilerTag}</span>
                      </div>
                    )}

                    {/* Top Headline Article Comments */}
                    {headlineItem.comments && headlineItem.comments.length > 0 && (
                      <div className="border-t border-line pt-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold tabular-nums text-amber-200 whitespace-nowrap">
                            이 기사 베스트 댓글 ({headlineItem.comments.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveTab('community')}
                            className="py-1 text-[10.5px] font-bold text-rose-300 hover:text-rose-200 cursor-pointer whitespace-nowrap"
                          >
                            해축 커뮤 더 보기 →
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {headlineItem.comments.map((c, idx) => (
                            <div
                              key={`${headlineItem.id}-topc-${idx}`}
                              className={`flex items-start justify-between gap-2 text-[11.5px] ${
                                c.isReply
                                  ? 'pl-3 border-l-2 border-line-strong'
                                  : ''
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="font-extrabold text-slate-400 mr-1.5 text-[10.5px]">
                                  {c.author}
                                </span>
                                <span className="text-slate-100">{c.text}</span>
                              </div>
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-300/85 font-bold tabular-nums shrink-0">
                                <ThumbsUp className="w-2.5 h-2.5" />
                                {c.likes}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </article>
                );
              })()}

                {/* ═══ LOWER SECTION: OTHER NEWS (Scroll down) ═══ */}
                {otherNewsItems.length > 0 && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="hud-title hud-title--mono text-xs tabular-nums">
                        그 외 최신 뉴스 ({otherNewsItems.length})
                      </span>
                      <span className="text-[10px] text-slate-500 whitespace-nowrap">
                        최근 라운드 순
                      </span>
                    </div>

                    {otherNewsItems.map((item) => {
                      const meta = CATEGORY_BADGE[item.category];
                      const hasComments = Boolean(item.comments && item.comments.length > 0);
                      const isExpanded = Boolean(expandedNewsIds[item.id]);
                      return (
                        <article
                          key={item.id}
                          className="rounded-lg border border-line bg-raised p-3 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`rounded border px-1.5 py-px font-extrabold whitespace-nowrap ${meta.cls}`}
                              >
                                {meta.label}
                              </span>
                              <span className="min-w-0 truncate font-bold text-slate-400">
                                {item.sourceLabel}
                              </span>
                            </div>
                            <span className="tabular-nums text-slate-500 whitespace-nowrap">
                              {formatRoundBadge(item.round, item.competition)}
                            </span>
                          </div>

                          <h4 className="text-xs sm:text-[13px] font-extrabold text-white leading-snug">
                            {item.headline}
                          </h4>
                          <p className="text-[11px] text-slate-300 leading-relaxed">
                            {item.body}
                          </p>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            {item.spoilerTag ? (
                              <span className="hud-chip border-emerald-500/35 bg-emerald-500/10 text-emerald-300">{item.spoilerTag}</span>
                            ) : (
                              <span />
                            )}

                            {hasComments && (
                              <button
                                type="button"
                                onClick={() => toggleExpand(item.id)}
                                className="inline-flex min-h-8 items-center gap-1 text-[10.5px] font-bold tabular-nums text-slate-400 hover:text-amber-200 cursor-pointer whitespace-nowrap"
                              >
                                <MessageCircle className="w-3 h-3" />
                                댓글 {item.comments!.length}
                                {isExpanded ? (
                                  <ChevronUp className="w-3 h-3" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" />
                                )}
                              </button>
                            )}
                          </div>

                          {hasComments && isExpanded && (
                            <div className="space-y-1.5 rounded-md bg-canvas p-2.5">
                              {item.comments!.map((c, idx) => (
                                <div
                                  key={`${item.id}-c-${idx}`}
                                  className={`flex items-start justify-between gap-2 text-[11px] ${
                                    c.isReply
                                      ? 'pl-2.5 border-l-2 border-line-strong'
                                      : ''
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <span className="font-extrabold text-slate-400 mr-1.5 text-[10px]">
                                      {c.author}
                                    </span>
                                    <span className="text-slate-200">{c.text}</span>
                                  </div>
                                  <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500 tabular-nums shrink-0">
                                    <ThumbsUp className="w-2.5 h-2.5" />
                                    {c.likes}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )
          ) : /* ═══ COMMUNITY TAB (FMKorea / DC Football Gallery Style) ═══ */
          communityPosts.length === 0 ? (
            <div className="empty-state py-8">
              첫 경기를 치르면 실시간 해축 커뮤 개념글·갈드컵·경기 후기가 올라옵니다.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-1.5 px-0.5">
                <span className="hud-title hud-title--crimson text-xs">
                  🔥 실시간 해외축구 커뮤니티 인기글 (개념글 · 갈드컵 · 여론)
                </span>
                <span className="text-[10px] text-slate-500 whitespace-nowrap">
                  매 라운드 자동 갱신
                </span>
              </div>

              {communityPosts.map((post) => (
                <article
                  key={post.id}
                  className="rounded-lg border border-line bg-raised p-3 space-y-2"
                >
                  {/* Post Meta Header */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`rounded border px-1.5 py-px font-black whitespace-nowrap ${BOARD_TAG_STYLE[post.boardTag]}`}
                      >
                        {post.boardTag}
                      </span>
                      <span className="min-w-0 font-bold text-slate-300 truncate">
                        {post.author}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="tabular-nums text-slate-500 whitespace-nowrap">
                        {formatRoundBadge(post.round, post.competition)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-slate-400 tabular-nums shrink-0">
                      <span className="inline-flex items-center gap-0.5">
                        <Eye className="w-3 h-3 text-slate-500" />
                        {post.views.toLocaleString()}
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-bold text-amber-300">
                        <ThumbsUp className="w-2.5 h-2.5" />
                        {post.upvotes}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-slate-500">
                        <ThumbsDown className="w-2.5 h-2.5" />
                        {post.downvotes}
                      </span>
                    </div>
                  </div>

                  {/* Post Title & Body */}
                  <h3 className="text-xs sm:text-sm font-black text-white leading-snug">
                    {post.title}
                  </h3>
                  <p className="text-[11.5px] sm:text-xs text-slate-300 leading-relaxed">
                    {post.body}
                  </p>

                  {/* Comments Thread */}
                  {post.comments.length > 0 && (
                    <div className="rounded-md bg-canvas p-2.5 space-y-1.5">
                      <div className="text-[10px] font-extrabold tabular-nums text-rose-300">
                        댓글 {post.comments.length}
                      </div>
                      {post.comments.map((c, idx) => (
                        <div
                          key={`${post.id}-cm-${idx}`}
                          className={`flex items-start justify-between gap-2 text-[11px] ${
                            c.isReply
                              ? 'pl-3 border-l-2 border-rose-500/40'
                              : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="font-extrabold text-slate-400 mr-1.5 text-[10px]">
                              {c.author}
                            </span>
                            <span className="text-slate-100">{c.text}</span>
                          </div>
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-300/80 font-bold tabular-nums shrink-0">
                            <ThumbsUp className="w-2.5 h-2.5" />
                            {c.likes}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
      </div>
    </div>
  );
}

export function NewsFeedModal({
  open,
  feed,
  clubName,
  managerAvatar,
  clubPrimaryColor,
  clubSecondaryColor,
  onClose,
  onMarkRead,
}: NewsFeedModalProps) {
  useBodyScrollLock(open);
  if (!open) return null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[85] flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="리그 뉴스 & 해축 커뮤니티"
        className="modal-panel flex w-full max-w-2xl max-h-[90dvh] flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header */}
        <div className="modal-header shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="modal-title modal-title--gold truncate">리그 뉴스 · 해축 커뮤</h2>
            <span className="hud-chip hidden sm:inline-flex">{clubName}</span>
            <InfoHelpButton
              title="리그 뉴스 · 해축 커뮤 활용법"
              align="left"
              guideTab="legacy"
              items={[
                '📰 주요 뉴스: 매 라운드 가장 큰 사건(우리 팀 출신 라이벌 이적 · 타 구단 대형 이적 · 빅매치 · 훈련장 각성 · 계약 만료 루머)이 13종 도트 일러스트와 함께 최상단 톱 뉴스로 노출됩니다.',
                '이적시장 1~3라운드 전과 시즌 막판에는 타 구단 핵심 에이스 NFS 해제·재계약 난항·여름 바이아웃 스포일러를 미리 확인할 수 있습니다.',
                '💬 해축 커뮤: 에펨·해축갤 스타일의 실시간 팬 반응(친정팀 배신 갈드컵 · 극장골 환호 · 패배/적응기 부진 여론)을 탭으로 넘겨보세요.',
              ]}
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="modal-close shrink-0"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <NewsFeedPanel
          feed={feed}
          clubName={clubName}
          managerAvatar={managerAvatar}
          clubPrimaryColor={clubPrimaryColor}
          clubSecondaryColor={clubSecondaryColor}
          onMarkRead={onMarkRead}
          onEscape={onClose}
        />
      </div>
    </div>
  );
}
