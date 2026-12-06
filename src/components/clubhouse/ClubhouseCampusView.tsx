import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  CloudRain,
  Compass,
  Gamepad2,
  Heart,
  Moon,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FORMATIONS } from '../../data/formations';
import {
  CHAR_SPRITE_H,
  CHAR_SPRITE_W,
  buildCharacterSpriteSheet,
  drawNpcPortraitCanvas,
  drawNpcStatusBadge,
  drawPixelHeartFx,
  drawRestingInjuredNpc,
  resolveManagerAppearance,
  resolvePlayerNpcAppearance,
  type CharacterSpriteSheet,
  type LayeredCharAppearance,
} from '../../engine/clubhouseCharacterSprites';
import {
  CAMPUS_LOGICAL_HEIGHT,
  CAMPUS_LOGICAL_WIDTH,
  buildCampusNpcsFromGameState,
  canEncourageThisRound,
  commandManagerMoveToPixel,
  createClubhouseWorld,
  determineCampusAtmosphere,
  findNearestInteractable,
  spawnEncouragementHearts,
  stepClubhouseWorld,
  tileToPixelCenter,
  warpManagerToZone,
} from '../../engine/clubhouseMapEngine';
import {
  CLUBHOUSE_TILE_SIZE,
  ProceduralClubhouseAtlas,
} from '../../engine/clubhousePixelAtlas';
import { clubhouseSfx } from '../../engine/clubhouseSfx';
import { getMoraleLabel, getMoraleTier } from '../../engine/conditionEngine';
import { TACTICS } from '../../engine/tacticEngine';
import { buildLiveTrophyCabinet } from '../../engine/trophyCabinetEngine';
import { useGame } from '../../store/GameContext';
import type {
  ClubhouseNpcEntity,
  ClubhousePendingInteraction,
  ClubhouseTrigger,
  ClubhouseWorld,
  ClubhouseZoneId,
} from '../../types/clubhouse';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';

export interface ClubhouseCampusViewProps {
  /** Pause keyboard capture while a modal sits above the dashboard */
  paused?: boolean;
  /** Next match short briefing shown at Manager Desk */
  nextMatchSummary?: {
    opponentName: string;
    isHome: boolean;
    competitionLabel: string;
    roundLabel: string;
  } | null;
  onOpenTacticsTab: () => void;
  onOpenTrainingTab: () => void;
  onOpenAcademyTab: () => void;
  onOpenMatchTab: () => void;
  onOpenTrophyCabinet: () => void;
  onInspectPlayer?: (playerId: string) => void;
}

type ActivePanelState =
  | { kind: 'npc'; npcId: string; justEncouraged: boolean; rewardText?: string }
  | { kind: 'trigger'; triggerId: string }
  | null;

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
}

function buildRainDrops(): RainDrop[] {
  const drops: RainDrop[] = [];
  for (let i = 0; i < 64; i += 1) {
    drops.push({
      x: (i * 53) % CAMPUS_LOGICAL_WIDTH,
      y: 192 + ((i * 37) % (CAMPUS_LOGICAL_HEIGHT - 192)),
      len: 4 + (i % 3),
      speed: 135 + (i % 4) * 18,
    });
  }
  return drops;
}

function NpcPixelPortrait({
  appearance,
}: {
  appearance: LayeredCharAppearance;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    drawNpcPortraitCanvas(ref.current, appearance);
  }, [appearance]);

  return (
    <canvas
      ref={ref}
      width={48}
      height={48}
      className="h-12 w-12 shrink-0 rounded-md border border-line-strong bg-[#0a1220]"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

const ZONE_WARP_BUTTONS: ReadonlyArray<{
  id: ClubhouseZoneId;
  label: string;
}> = [
  { id: 'office', label: '전술실' },
  { id: 'locker', label: '라커룸' },
  { id: 'pitch', label: '훈련장' },
  { id: 'academy', label: '아카데미' },
];

export function ClubhouseCampusView({
  paused = false,
  nextMatchSummary = null,
  onOpenTacticsTab,
  onOpenTrainingTab,
  onOpenAcademyTab,
  onOpenMatchTab,
  onOpenTrophyCabinet,
  onInspectPlayer,
}: ClubhouseCampusViewProps) {
  const {
    state,
    activeTactic,
    chemistry,
    encourageClubhousePlayer,
  } = useGame();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const atlasRef = useRef<ProceduralClubhouseAtlas | null>(null);
  const worldRef = useRef<ClubhouseWorld | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const dpadRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hoverWorldRef = useRef<{ x: number; y: number } | null>(null);
  const rainRef = useRef<RainDrop[]>(buildRainDrops());

  // Sprite caches (built lazily in browser)
  const managerSheetsRef = useRef<{
    key: string;
    indoor: CharacterSpriteSheet | null;
    outdoor: CharacterSpriteSheet | null;
  }>({ key: '', indoor: null, outdoor: null });
  const npcSpritesRef = useRef<
    Map<
      string,
      { key: string; appearance: LayeredCharAppearance; sheet: CharacterSpriteSheet | null }
    >
  >(new Map());

  const [currentZone, setCurrentZone] = useState<ClubhouseZoneId>('office');
  const [activePanel, setActivePanel] = useState<ActivePanelState>(null);
  const [nearbyHint, setNearbyHint] = useState<{
    interaction: ClubhousePendingInteraction;
    label: string;
  } | null>(null);
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => clubhouseSfx.isMuted());
  const [showDpad, setShowDpad] = useState<boolean>(false);

  const season = state.season;
  const currentRound = season?.currentRound ?? 0;
  const encourageAvailable = canEncourageThisRound(
    season?.clubhouseState,
    currentRound,
  );
  const liveTrophies = useMemo(() => buildLiveTrophyCabinet(state), [state]);
  const trophyCount = liveTrophies.length;
  const atmosphere = useMemo(() => determineCampusAtmosphere(state), [state]);

  // Formation magnet coordinates for the office tactical whiteboard
  const formationMagnetCoords = useMemo(() => {
    const slots = FORMATIONS[state.formation]?.slots ?? [];
    return slots.map((s) => {
      // Map pitch (x: 0..100, y: 0..100) into whiteboard mini-pitch (x: 8..28, y: 8..20)
      const mx = Math.round(8 + ((100 - s.y) / 100) * 20);
      const my = Math.round(8 + (s.x / 100) * 12);
      return [mx, my] as const;
    });
  }, [state.formation]);

  // Sync world NPCs whenever round / squad / focused / tactics / conditions change
  const syncedNpcs = useMemo(() => buildCampusNpcsFromGameState(state), [state]);

  const syncedNpcsRef = useRef<ClubhouseNpcEntity[]>(syncedNpcs);
  const trophyCountRef = useRef<number>(trophyCount);
  const magnetCoordsRef = useRef(formationMagnetCoords);
  const clubColorsRef = useRef({
    primary: state.userClub.primaryColor,
    secondary: state.userClub.secondaryColor,
  });
  const managerAvatarRef = useRef(state.manager.avatar);

  useEffect(() => {
    syncedNpcsRef.current = syncedNpcs;
    trophyCountRef.current = trophyCount;
    magnetCoordsRef.current = formationMagnetCoords;
    clubColorsRef.current = {
      primary: state.userClub.primaryColor,
      secondary: state.userClub.secondaryColor,
    };
    managerAvatarRef.current = state.manager.avatar;

    if (!worldRef.current) {
      worldRef.current = createClubhouseWorld(state);
    } else {
      // Preserve live manager coordinates while updating squad NPCs, dialogue, & atmosphere
      const prevNpcsById = new Map(worldRef.current.npcs.map((n) => [n.id, n]));
      const mergedNpcs = syncedNpcs.map((fresh) => {
        const old = prevNpcsById.get(fresh.id);
        if (old && old.slotId === fresh.slotId) {
          return {
            ...fresh,
            x: old.x,
            y: old.y,
            targetX: old.targetX,
            targetY: old.targetY,
            dir: old.dir,
            animPhase: old.animPhase,
            heartFxTimer: old.heartFxTimer,
          };
        }
        return fresh;
      });
      worldRef.current.npcs = mergedNpcs;
      worldRef.current.weather = atmosphere.weather;
      worldRef.current.timeOfDay = atmosphere.timeOfDay;
    }
  }, [
    state,
    syncedNpcs,
    trophyCount,
    formationMagnetCoords,
    atmosphere.weather,
    atmosphere.timeOfDay,
  ]);

  const openInteraction = useCallback(
    (interaction: ClubhousePendingInteraction) => {
      if (interaction.kind === 'npc') {
        const npc = syncedNpcsRef.current.find((n) => n.id === interaction.npcId);
        if (npc?.hasExclamation) {
          clubhouseSfx.playBubblePop();
        } else {
          clubhouseSfx.playInteract();
        }
        setActivePanel({
          kind: 'npc',
          npcId: interaction.npcId,
          justEncouraged: false,
        });
      } else {
        clubhouseSfx.playInteract();
        setActivePanel({ kind: 'trigger', triggerId: interaction.triggerId });
      }
    },
    [],
  );

  const handleToggleMute = useCallback(() => {
    setSfxMuted((prev) => {
      const next = !prev;
      clubhouseSfx.setMuted(next);
      return next;
    });
  }, []);

  const handleWarpZone = useCallback((zoneId: ClubhouseZoneId) => {
    if (!worldRef.current) return;
    warpManagerToZone(worldRef.current, zoneId);
    setCurrentZone(zoneId);
    setActivePanel(null);
    clubhouseSfx.playWarp();
  }, []);

  const handleTriggerNearest = useCallback(() => {
    const world = worldRef.current;
    if (!world) return;
    const nearest = findNearestInteractable(world, 34);
    if (nearest) {
      openInteraction(nearest);
    }
  }, [openInteraction]);

  // Keyboard listener (WASD / Arrows / E / Space / Enter / Escape)
  useEffect(() => {
    const isInputFocused = () => {
      const el = document.activeElement;
      if (!el) return false;
      const tag = el.tagName.toLowerCase();
      return (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        (el as HTMLElement).isContentEditable
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (paused || isInputFocused()) return;
      const key = e.key.toLowerCase();
      if (
        key === 'arrowup' ||
        key === 'arrowdown' ||
        key === 'arrowleft' ||
        key === 'arrowright' ||
        key === 'w' ||
        key === 'a' ||
        key === 's' ||
        key === 'd'
      ) {
        e.preventDefault();
        keysRef.current.add(key);
        return;
      }
      if (key === 'e' || key === ' ' || key === 'enter') {
        if (activePanel) {
          if (key === 'e') {
            e.preventDefault();
            setActivePanel(null);
          }
          return;
        }
        const world = worldRef.current;
        if (!world) return;
        const nearest = findNearestInteractable(world, 34);
        if (nearest) {
          e.preventDefault();
          openInteraction(nearest);
        }
        return;
      }
      if (key === 'escape' && activePanel) {
        setActivePanel(null);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    const onBlur = () => {
      keysRef.current.clear();
      dpadRef.current = { x: 0, y: 0 };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [paused, activePanel, openInteraction]);

  // Main animation & rendering loop
  useEffect(() => {
    if (!atlasRef.current) {
      atlasRef.current = new ProceduralClubhouseAtlas();
    }
    if (!worldRef.current) {
      worldRef.current = createClubhouseWorld(state);
    }

    let rafId = 0;
    let lastTs = performance.now();
    let hintThrottle = 0;

    const ensureManagerSheets = () => {
      const av = managerAvatarRef.current;
      const cc = clubColorsRef.current;
      const key = `${av.gender}|${av.skinTone}|${av.hairStyle}|${av.hairColor}|${av.outfit}|${cc.primary}|${cc.secondary}`;
      if (managerSheetsRef.current.key !== key) {
        const indoorApp = resolveManagerAppearance({
          avatar: av,
          clubPrimary: cc.primary,
          clubSecondary: cc.secondary,
          isOutdoorTracksuit: false,
        });
        const outdoorApp = resolveManagerAppearance({
          avatar: av,
          clubPrimary: cc.primary,
          clubSecondary: cc.secondary,
          isOutdoorTracksuit: true,
        });
        managerSheetsRef.current = {
          key,
          indoor: buildCharacterSpriteSheet(indoorApp),
          outdoor: buildCharacterSpriteSheet(outdoorApp),
        };
      }
    };

    const getNpcSpriteEntry = (npc: ClubhouseNpcEntity) => {
      const cc = clubColorsRef.current;
      const key = `${npc.player.id}|${npc.roleTag}|${npc.isAcademyYouth ? 1 : 0}|${cc.primary}|${cc.secondary}`;
      const cached = npcSpritesRef.current.get(npc.id);
      if (cached && cached.key === key) return cached;
      const appearance = resolvePlayerNpcAppearance({
        player: npc.player,
        clubPrimary: cc.primary,
        clubSecondary: cc.secondary,
        roleTag: npc.roleTag,
        isAcademyYouth: npc.isAcademyYouth,
      });
      const entry = {
        key,
        appearance,
        sheet: buildCharacterSpriteSheet(appearance),
      };
      npcSpritesRef.current.set(npc.id, entry);
      return entry;
    };

    const drawPixelFootball = (
      ctx: CanvasRenderingContext2D,
      bx: number,
      by: number,
      bz: number,
    ) => {
      const x = Math.round(bx);
      const y = Math.round(by);
      const z = Math.round(bz);
      // Shadow on turf
      ctx.fillStyle = 'rgba(8, 20, 12, 0.36)';
      ctx.fillRect(x - 2, y, 5, 2);
      // 4x4 crisp pixel football lifted by z
      const ly = y - 3 - z;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x - 2, ly - 1, 5, 5);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x - 1, ly, 3, 3);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x, ly + 1, 1, 1);
    };

    const drawNameplate = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      bottomY: number,
      text: string,
      accentHex: string,
    ) => {
      ctx.save();
      ctx.font = 'bold 8px ui-monospace, SFMono-Regular, Menlo, monospace';
      const w = Math.min(84, Math.max(30, Math.ceil(ctx.measureText(text).width) + 8));
      const x = Math.round(Math.max(4, Math.min(CAMPUS_LOGICAL_WIDTH - w - 4, cx - w / 2)));
      const y = Math.round(bottomY);
      ctx.fillStyle = 'rgba(9, 13, 22, 0.88)';
      ctx.fillRect(x, y, w, 11);
      ctx.fillStyle = accentHex;
      ctx.fillRect(x, y, 2, 11);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 10);
      ctx.fillStyle = '#f1f5f9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + w / 2 + 1, y + 6, w - 6);
      ctx.restore();
    };

    const renderFrame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      const world = worldRef.current;
      const canvas = canvasRef.current;
      const atlas = atlasRef.current;
      if (!world || !canvas || !atlas) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      // Compute directional input
      let moveX = dpadRef.current.x;
      let moveY = dpadRef.current.y;
      if (keysRef.current.has('arrowleft') || keysRef.current.has('a')) moveX -= 1;
      if (keysRef.current.has('arrowright') || keysRef.current.has('d')) moveX += 1;
      if (keysRef.current.has('arrowup') || keysRef.current.has('w')) moveY -= 1;
      if (keysRef.current.has('arrowdown') || keysRef.current.has('s')) moveY += 1;

      const stepRes = stepClubhouseWorld(world, { moveX, moveY }, dt);
      if (stepRes.footstepSurface) {
        clubhouseSfx.playStep(stepRes.footstepSurface);
      }
      if (stepRes.zoneChanged) {
        setCurrentZone(stepRes.zoneChanged);
      }
      if (stepRes.arrivedInteraction) {
        openInteraction(stepRes.arrivedInteraction);
      }

      // Update nearest interactable hint cleanly at ~8Hz
      hintThrottle += dt;
      if (hintThrottle >= 0.12) {
        hintThrottle = 0;
        const near = findNearestInteractable(world, 34);
        if (!near) {
          setNearbyHint((prev) => (prev ? null : prev));
        } else {
          let label = '';
          if (near.kind === 'npc') {
            const found = world.npcs.find((n) => n.id === near.npcId);
            label = found
              ? `${found.player.name} (${found.player.mainPositions[0] ?? found.player.position})`
              : '선수 대화';
          } else {
            const trig = world.map.layers.triggers.find((t) => t.id === near.triggerId);
            label = trig ? trig.label : '시설 상호작용';
          }
          setNearbyHint((prev) => {
            if (
              prev &&
              prev.interaction.kind === near.kind &&
              prev.label === label
            ) {
              return prev;
            }
            return { interaction: near, label };
          });
        }
      }

      // Render Canvas
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, CAMPUS_LOGICAL_WIDTH, CAMPUS_LOGICAL_HEIGHT);

      const cc = clubColorsRef.current;
      const isNight = world.timeOfDay === 'night';
      const propOpts = {
        clubPrimary: cc.primary,
        clubSecondary: cc.secondary,
        trophyCount: trophyCountRef.current,
        formationMagnetCoords: magnetCoordsRef.current,
        isNight,
        timeSec: world.timeSec,
      };

      // LAYER 1: Ground tiles
      const { ground, props, overhead, triggers } = world.map.layers;
      for (let ty = 0; ty < world.map.height; ty += 1) {
        const row = ground[ty];
        for (let tx = 0; tx < world.map.width; tx += 1) {
          atlas.drawGroundTile(
            ctx,
            row[tx],
            tx * CLUBHOUSE_TILE_SIZE,
            ty * CLUBHOUSE_TILE_SIZE,
            tx,
            ty,
            cc.primary,
            cc.secondary,
          );
        }
      }

      // Subtle sunlit window floor glow in morning mode
      if (!isNight) {
        ctx.fillStyle = 'rgba(254, 243, 199, 0.13)';
        for (const wx of [6, 7, 10, 15, 29, 33]) {
          ctx.fillRect(wx * 16 + 2, 32, 12, 22);
        }
      }

      // Subtle A* path breadcrumbs & pulsing destination target ring
      if (world.manager.path.length > world.manager.pathIndex) {
        ctx.fillStyle = 'rgba(52, 211, 153, 0.45)';
        for (let i = world.manager.pathIndex; i < world.manager.path.length; i += 1) {
          const pt = world.manager.path[i];
          ctx.fillRect(pt.tx * 16 + 7, pt.ty * 16 + 7, 2, 2);
        }
      }
      if (world.manager.targetRingTile && world.manager.targetRingTimer > 0) {
        const rt = world.manager.targetRingTile;
        const pulse = Math.sin(world.timeSec * 10) * 0.5 + 0.5;
        ctx.save();
        ctx.strokeStyle = `rgba(52, 211, 153, ${(0.45 + pulse * 0.45).toFixed(2)})`;
        ctx.lineWidth = 1;
        const inset = Math.round(2 + (1 - pulse) * 2);
        ctx.strokeRect(
          rt.tx * 16 + inset + 0.5,
          rt.ty * 16 + inset + 0.5,
          16 - inset * 2 - 1,
          16 - inset * 2 - 1,
        );
        ctx.restore();
      }

      // LAYER 2: Y-Sorted Props + Manager + NPCs + Footballs
      ensureManagerSheets();
      type Drawable = { footY: number; draw: () => void };
      const drawables: Drawable[] = [];

      for (const prop of props) {
        drawables.push({
          footY: prop.footY,
          draw: () => {
            atlas.drawProp(
              ctx,
              prop,
              prop.tx * CLUBHOUSE_TILE_SIZE,
              prop.ty * CLUBHOUSE_TILE_SIZE,
              propOpts,
            );
          },
        });
      }

      // Manager sprite (auto indoor suit vs outdoor club tracksuit)
      const mgr = world.manager;
      const activeMgrSheet = mgr.isOutdoorOutfit
        ? managerSheetsRef.current.outdoor
        : managerSheetsRef.current.indoor;
      drawables.push({
        footY: mgr.y,
        draw: () => {
          if (!activeMgrSheet) return;
          const frameIdx = mgr.isMoving ? Math.floor(mgr.animPhase) % 4 : 0;
          const idleBob =
            !mgr.isMoving && Math.sin(world.timeSec * 3.1) > 0.6 ? -1 : 0;
          const sprite = activeMgrSheet.frames[mgr.dir][frameIdx];
          ctx.drawImage(
            sprite,
            Math.round(mgr.x - CHAR_SPRITE_W / 2),
            Math.round(mgr.y - CHAR_SPRITE_H + 3 + idleBob),
          );
          // Subtle emerald player indicator triangle above manager head
          const indicatorY = Math.round(mgr.y - CHAR_SPRITE_H - 1 + idleBob);
          ctx.fillStyle = '#10b981';
          ctx.fillRect(Math.round(mgr.x - 2), indicatorY, 5, 1);
          ctx.fillRect(Math.round(mgr.x - 1), indicatorY + 1, 3, 1);
          ctx.fillRect(Math.round(mgr.x), indicatorY + 2, 1, 1);
        },
      });

      // Squad NPCs
      for (const npc of world.npcs) {
        const entry = getNpcSpriteEntry(npc);
        drawables.push({
          footY: npc.y,
          draw: () => {
            if (npc.routine === 'medical_rest') {
              drawRestingInjuredNpc(
                ctx,
                entry.appearance,
                npc.x - 16,
                npc.y - 14,
                world.timeSec,
              );
              return;
            }
            if (!entry.sheet) return;
            const isWalking =
              npc.routine === 'locker_wander' ||
              npc.routine === 'pitch_dribble' ||
              (npc.routine === 'academy_drill' && !npc.partnerNpcId);
            const movingNow =
              isWalking &&
              Math.hypot(npc.targetX - npc.x, npc.targetY - npc.y) > 2.4;
            const frameIdx = movingNow
              ? Math.floor(npc.animPhase) % 4
              : npc.routine === 'pitch_pass' || npc.routine === 'academy_drill'
                ? Math.floor(npc.animPhase) % 2 === 0
                  ? 0
                  : 1
                : 0;
            const sprite = entry.sheet.frames[npc.dir][frameIdx];
            ctx.drawImage(
              sprite,
              Math.round(npc.x - CHAR_SPRITE_W / 2),
              Math.round(npc.y - CHAR_SPRITE_H + 3),
            );
          },
        });
      }

      // Training drill footballs
      for (const ball of world.balls) {
        drawables.push({
          footY: ball.y + 1,
          draw: () => drawPixelFootball(ctx, ball.x, ball.y, ball.z),
        });
      }

      drawables.sort((a, b) => a.footY - b.footY);
      for (const item of drawables) {
        item.draw();
      }

      // LAYER 3: Overhead layer (door arches, tree canopies, floodlight heads)
      for (const ov of overhead) {
        atlas.drawOverhead(
          ctx,
          ov,
          ov.tx * CLUBHOUSE_TILE_SIZE,
          ov.ty * CLUBHOUSE_TILE_SIZE,
          propOpts,
        );
      }

      // LAYER 4: Atmosphere Lighting & Weather (Morning sun / UCL-Cup Night + Searchlights / Rain)
      if (isNight) {
        // Outdoor deep navy night shroud (ty >= 12 -> y >= 192)
        ctx.fillStyle = 'rgba(7, 15, 34, 0.36)';
        ctx.fillRect(0, 192, CAMPUS_LOGICAL_WIDTH, CAMPUS_LOGICAL_HEIGHT - 192);
        // Subtle indoor cozy evening tint
        ctx.fillStyle = 'rgba(12, 20, 42, 0.14)';
        ctx.fillRect(0, 0, CAMPUS_LOGICAL_WIDTH, 192);
        // Floodlight searchlight cones on outdoor training pitch & youth pitch
        const beamPositions = [24, 296, 540];
        for (const bx of beamPositions) {
          const grad = ctx.createRadialGradient(bx, 224, 6, bx, 286, 128);
          grad.addColorStop(0, 'rgba(254, 240, 138, 0.22)');
          grad.addColorStop(0.55, 'rgba(186, 230, 253, 0.08)');
          grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(Math.max(0, bx - 128), 192, 256, 192);
        }
      } else {
        // Warm morning sunlight shimmer across outdoor turf
        ctx.fillStyle = 'rgba(254, 249, 195, 0.04)';
        ctx.fillRect(0, 192, CAMPUS_LOGICAL_WIDTH, CAMPUS_LOGICAL_HEIGHT - 192);
      }

      // Outdoor-only crisp pixel rain particles
      if (world.weather === 'rain') {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
        for (const drop of rainRef.current) {
          drop.y += drop.speed * dt;
          drop.x -= drop.speed * 0.22 * dt;
          if (drop.y >= CAMPUS_LOGICAL_HEIGHT - 4) {
            drop.y = 192 + (drop.y % 16);
          }
          if (drop.x < 0) drop.x += CAMPUS_LOGICAL_WIDTH;
          ctx.fillRect(Math.round(drop.x), Math.round(drop.y), 1, drop.len);
        }
      }

      // LAYER 5: Overhead Status Icons, Floating Hearts, & Proximity Nameplates
      for (const npc of world.npcs) {
        const headTopY =
          npc.routine === 'medical_rest' ? npc.y - 14 : npc.y - CHAR_SPRITE_H + 4;
        if (npc.badgeIcon) {
          drawNpcStatusBadge(ctx, npc.badgeIcon, npc.x, headTopY, world.timeSec);
        }
        // Proximity or hover pixel nameplate
        const distToMgr = Math.hypot(npc.x - mgr.x, npc.y - mgr.y);
        const distToHover = hoverWorldRef.current
          ? Math.hypot(npc.x - hoverWorldRef.current.x, npc.y - 8 - hoverWorldRef.current.y)
          : 999;
        if (distToMgr <= 58 || distToHover <= 20) {
          const shortName =
            npc.player.name.length > 8
              ? `${npc.player.name.slice(0, 7)}…`
              : npc.player.name;
          const plateAccent = npc.isInjured
            ? '#f43f5e'
            : npc.isFocused
              ? '#a855f7'
              : npc.isAcademyYouth
                ? '#38bdf8'
                : '#10b981';
          drawNameplate(ctx, npc.x, npc.y + 4, shortName, plateAccent);
        }
      }

      // Trigger subtle highlight diamond when manager is close
      for (const trig of triggers) {
        const ip = tileToPixelCenter(trig.interactTx, trig.interactTy);
        const dist = Math.hypot(ip.x - mgr.x, ip.y - mgr.y);
        if (dist <= 40) {
          const bob = Math.round(Math.sin(world.timeSec * 5) * 1.5);
          const cx = Math.round(trig.tx * 16 + 8);
          const cy = Math.round(trig.ty * 16 - 4 + bob);
          ctx.fillStyle = '#090d16';
          ctx.fillRect(cx - 5, cy - 5, 11, 10);
          ctx.fillStyle = '#34d399';
          ctx.fillRect(cx - 4, cy - 4, 9, 8);
          ctx.fillStyle = '#052e16';
          ctx.font = 'bold 7px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('E', cx + 0.5, cy + 0.5);
        }
      }

      // Floating pixel hearts
      for (const fx of world.floatingFx) {
        if (fx.kind === 'heart') {
          drawPixelHeartFx(ctx, fx.x, fx.y, fx.life / fx.maxLife);
        }
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [state, openInteraction]);

  // Canvas pointer click / tap -> A* pathfinding + auto-interact
  const getWorldCoordsFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const wx = ((clientX - rect.left) / rect.width) * CAMPUS_LOGICAL_WIDTH;
    const wy = ((clientY - rect.top) / rect.height) * CAMPUS_LOGICAL_HEIGHT;
    return {
      x: Math.max(0, Math.min(CAMPUS_LOGICAL_WIDTH - 1, wx)),
      y: Math.max(0, Math.min(CAMPUS_LOGICAL_HEIGHT - 1, wy)),
    };
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = getWorldCoordsFromPointer(e.clientX, e.clientY);
    const world = worldRef.current;
    if (!pt || !world) return;
    const res = commandManagerMoveToPixel(world, pt.x, pt.y);
    if (res.instantInteraction) {
      openInteraction(res.instantInteraction);
    } else if (res.startedPath) {
      setActivePanel(null);
      clubhouseSfx.playStep(world.manager.isOutdoorOutfit ? 'grass' : 'indoor');
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    hoverWorldRef.current = getWorldCoordsFromPointer(e.clientX, e.clientY);
  };

  const handleCanvasMouseLeave = () => {
    hoverWorldRef.current = null;
  };

  // Resolve currently active NPC or Trigger for the RPG dialogue box
  const activeNpc: ClubhouseNpcEntity | null = useMemo(() => {
    if (!activePanel || activePanel.kind !== 'npc') return null;
    return syncedNpcs.find((n) => n.id === activePanel.npcId) ?? null;
  }, [activePanel, syncedNpcs]);

  const activeNpcAppearance = useMemo(() => {
    if (!activeNpc) return null;
    return resolvePlayerNpcAppearance({
      player: activeNpc.player,
      clubPrimary: state.userClub.primaryColor,
      clubSecondary: state.userClub.secondaryColor,
      roleTag: activeNpc.roleTag,
      isAcademyYouth: activeNpc.isAcademyYouth,
    });
  }, [activeNpc, state.userClub.primaryColor, state.userClub.secondaryColor]);

  const activeTrigger: ClubhouseTrigger | null = useMemo(() => {
    if (!activePanel || activePanel.kind !== 'trigger') return null;
    const world = createClubhouseWorld(state);
    return (
      world.map.layers.triggers.find((t) => t.id === activePanel.triggerId) ??
      null
    );
  }, [activePanel, state]);

  const handleEncourageActiveNpc = () => {
    if (!activeNpc || !encourageAvailable) return;
    encourageClubhousePlayer(activeNpc.player.id);
    if (worldRef.current) {
      spawnEncouragementHearts(worldRef.current, activeNpc.id);
    }
    clubhouseSfx.playEncourageFanfare();
    setActivePanel({
      kind: 'npc',
      npcId: activeNpc.id,
      justEncouraged: true,
      rewardText: activeNpc.dialogue.rewardPreview,
    });
  };

  const zoneLabelMap: Record<ClubhouseZoneId, string> = {
    office: '감독실 · 전술실',
    locker: '라커룸 · 메디컬',
    pitch: '야외 훈련장',
    academy: '유스 아카데미 구장',
  };

  const injuredNpcs = useMemo(
    () => syncedNpcs.filter((n) => n.isInjured),
    [syncedNpcs],
  );
  const focusedNpcs = useMemo(
    () => syncedNpcs.filter((n) => n.isFocused || Boolean(n.assignedRoleId)),
    [syncedNpcs],
  );
  const academyCount = season?.academyYouth?.length ?? 0;

  // D-Pad hold helpers for one-handed 360px mobile play
  const setDpad = (x: number, y: number) => {
    dpadRef.current = { x, y };
  };

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* Top Campus HUD Bar */}
      <div className="rounded-lg border border-line bg-panel px-2.5 py-2 sm:px-3.5 sm:py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-extrabold text-emerald-200 whitespace-nowrap">
              <Compass className="h-3 w-3 shrink-0 text-emerald-300" />
              {zoneLabelMap[currentZone]}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                atmosphere.timeOfDay === 'night'
                  ? 'border-sky-400/35 bg-sky-500/12 text-sky-200'
                  : 'border-amber-400/30 bg-amber-500/10 text-amber-200'
              }`}
            >
              {atmosphere.weather === 'rain' ? (
                <>
                  <CloudRain className="h-3 w-3 shrink-0" />
                  우중 훈련
                </>
              ) : atmosphere.timeOfDay === 'night' ? (
                <>
                  <Moon className="h-3 w-3 shrink-0" />
                  야간전 대비
                </>
              ) : (
                <>
                  <Sun className="h-3 w-3 shrink-0" />
                  오전 훈련
                </>
              )}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums whitespace-nowrap ${
                encourageAvailable
                  ? 'border-rose-400/40 bg-rose-500/12 text-rose-200'
                  : 'border-line bg-canvas text-slate-400'
              }`}
            >
              <Heart
                className={`h-3 w-3 shrink-0 ${
                  encourageAvailable ? 'text-rose-400 fill-rose-400' : 'text-slate-500'
                }`}
              />
              {encourageAvailable ? '격려 가능 1/1' : '격려 완료 0/1'}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowDpad((v) => !v)}
              title="모바일 방향 패드 표시 전환"
              className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[10.5px] font-bold transition-colors cursor-pointer touch-manipulation whitespace-nowrap ${
                showDpad
                  ? 'border-emerald-400/60 bg-emerald-500/18 text-emerald-100'
                  : 'border-line bg-canvas text-slate-300 hover:text-white'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">패드</span>
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              title={sfxMuted ? '효과음 켜기' : '효과음 끄기'}
              aria-label={sfxMuted ? '효과음 켜기' : '효과음 끄기'}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-line bg-canvas text-slate-300 hover:text-white transition-colors cursor-pointer touch-manipulation"
            >
              {sfxMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-slate-500" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
              )}
            </button>
          </div>
        </div>

        {/* 1-Click 4-Zone Instant Warp Bar (Zero Walking Fatigue) */}
        <div className="grid grid-cols-4 gap-1 sm:gap-1.5">
          {ZONE_WARP_BUTTONS.map((btn) => {
            const active = currentZone === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => handleWarpZone(btn.id)}
                className={`inline-flex min-h-8 items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer touch-manipulation whitespace-nowrap ${
                  active
                    ? 'border-emerald-400/70 bg-emerald-500/18 text-emerald-100'
                    : 'border-line bg-canvas text-slate-300 hover:border-line-strong hover:text-white'
                }`}
              >
                <span className="truncate">{btn.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Seamless 36x24 Pixel Campus Canvas */}
      <div className="relative overflow-hidden rounded-lg border border-line-strong bg-[#070c14]">
        <canvas
          ref={canvasRef}
          width={CAMPUS_LOGICAL_WIDTH}
          height={CAMPUS_LOGICAL_HEIGHT}
          onClick={handleCanvasClick}
          onMouseMove={handleCanvasMouseMove}
          onMouseLeave={handleCanvasMouseLeave}
          className="block w-full aspect-[3/2] cursor-pointer select-none touch-manipulation"
          style={{ imageRendering: 'pixelated' }}
        />

        {/* Subtle corner keybind hint (desktop only, ultra-clean) */}
        <div className="pointer-events-none hidden sm:flex items-center gap-2 absolute bottom-2 right-2 rounded border border-line bg-[#090d16]/85 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
          <span>WASD / 방향키 · 클릭 이동</span>
          <span className="text-slate-500">|</span>
          <span>E 상호작용</span>
        </div>
      </div>

      {/* Optional Compact Mobile One-Handed D-Pad */}
      {showDpad && (
        <div className="rounded-lg border border-line bg-panel px-3 py-2.5 flex items-center justify-between gap-3">
          <div className="grid grid-cols-3 gap-1 w-[124px] shrink-0">
            <div />
            <button
              type="button"
              onPointerDown={() => setDpad(0, -1)}
              onPointerUp={() => setDpad(0, 0)}
              onPointerLeave={() => setDpad(0, 0)}
              onPointerCancel={() => setDpad(0, 0)}
              aria-label="위로 이동"
              className="flex h-9 w-9 items-center justify-center rounded border border-line-strong bg-raised text-slate-100 active:bg-emerald-500/25 touch-manipulation select-none"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
            <div />
            <button
              type="button"
              onPointerDown={() => setDpad(-1, 0)}
              onPointerUp={() => setDpad(0, 0)}
              onPointerLeave={() => setDpad(0, 0)}
              onPointerCancel={() => setDpad(0, 0)}
              aria-label="왼쪽 이동"
              className="flex h-9 w-9 items-center justify-center rounded border border-line-strong bg-raised text-slate-100 active:bg-emerald-500/25 touch-manipulation select-none"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onPointerDown={() => setDpad(0, 1)}
              onPointerUp={() => setDpad(0, 0)}
              onPointerLeave={() => setDpad(0, 0)}
              onPointerCancel={() => setDpad(0, 0)}
              aria-label="아래로 이동"
              className="flex h-9 w-9 items-center justify-center rounded border border-line-strong bg-raised text-slate-100 active:bg-emerald-500/25 touch-manipulation select-none"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
            <button
              type="button"
              onPointerDown={() => setDpad(1, 0)}
              onPointerUp={() => setDpad(0, 0)}
              onPointerLeave={() => setDpad(0, 0)}
              onPointerCancel={() => setDpad(0, 0)}
              aria-label="오른쪽 이동"
              className="flex h-9 w-9 items-center justify-center rounded border border-line-strong bg-raised text-slate-100 active:bg-emerald-500/25 touch-manipulation select-none"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col items-end gap-1.5 min-w-0">
            <span className="text-[11px] text-slate-400 truncate max-w-full">
              {nearbyHint ? nearbyHint.label : '바닥을 탭해 바로 이동'}
            </span>
            <button
              type="button"
              disabled={!nearbyHint}
              onClick={handleTriggerNearest}
              className="btn-primary h-10 px-4 text-xs font-extrabold disabled:opacity-40 whitespace-nowrap"
            >
              확인 / 대화
            </button>
          </div>
        </div>
      )}

      {/* Bottom RPG Dialogue & Facility Interaction Box */}
      {activePanel && activePanel.kind === 'npc' && activeNpc && activeNpcAppearance ? (
        <div
          className="rounded-lg border border-emerald-400/45 bg-[#0b1220] p-3 sm:p-4 space-y-3"
          style={{ wordBreak: 'keep-all' }}
        >
          <div className="flex items-start gap-3">
            <NpcPixelPortrait appearance={activeNpcAppearance} />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="text-sm sm:text-[15px] font-extrabold text-white truncate">
                    {activeNpc.player.name}
                  </span>
                  <span className="rounded border border-line-strong bg-raised px-1.5 py-px font-display text-[10px] font-extrabold text-slate-200">
                    {activeNpc.player.mainPositions[0] ?? activeNpc.player.position} · OVR{' '}
                    {activeNpc.player.ovr}
                  </span>
                  {!activeNpc.isAcademyYouth && (
                    <span
                      className={`rounded border px-1.5 py-px text-[10px] font-bold ${
                        getMoraleTier(activeNpc.morale) === 'ecstatic' ||
                        getMoraleTier(activeNpc.morale) === 'high'
                          ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-200'
                          : getMoraleTier(activeNpc.morale) === 'low' ||
                              getMoraleTier(activeNpc.morale) === 'frozen'
                            ? 'border-rose-500/40 bg-rose-500/12 text-rose-200'
                            : 'border-line bg-panel text-slate-300'
                      }`}
                    >
                      사기 {getMoraleLabel(activeNpc.morale)}
                    </span>
                  )}
                  <span className="rounded border border-sky-400/30 bg-sky-500/10 px-1.5 py-px text-[10px] font-bold text-sky-200">
                    {activeNpc.dialogue.moodTag}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  aria-label="대화창 닫기"
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-line bg-panel text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="space-y-1 pt-0.5 text-xs sm:text-[13px] leading-relaxed text-slate-200">
                {activePanel.justEncouraged ? (
                  <>
                    <p className="text-emerald-200 font-semibold">
                      “{activeNpc.dialogue.encouragedReply}”
                    </p>
                    <p className="text-[11px] font-bold text-rose-300">
                      ♥ 1:1 격려 완료 · {activePanel.rewardText ?? activeNpc.dialogue.rewardPreview}
                    </p>
                  </>
                ) : (
                  activeNpc.dialogue.lines.map((line, i) => (
                    <p key={i}>“{line}”</p>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {!activePanel.justEncouraged && (
                <button
                  type="button"
                  disabled={!encourageAvailable}
                  onClick={handleEncourageActiveNpc}
                  className="btn-primary inline-flex min-h-8 items-center gap-1.5 px-3 py-1 text-xs font-extrabold disabled:opacity-40 whitespace-nowrap"
                >
                  <Heart className="h-3.5 w-3.5 shrink-0" />
                  {encourageAvailable
                    ? `1:1 격려하기 (${activeNpc.dialogue.rewardPreview})`
                    : '이번 라운드 격려 사용 완료'}
                </button>
              )}
              {activeNpc.isAcademyYouth ? (
                <button
                  type="button"
                  onClick={onOpenAcademyTab}
                  className="btn-ghost min-h-8 px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                >
                  아카데미 열기
                </button>
              ) : (
                <>
                  {onInspectPlayer && (
                    <button
                      type="button"
                      onClick={() => onInspectPlayer(activeNpc.player.id)}
                      className="btn-ghost min-h-8 px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                    >
                      선수 상세
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenTrainingTab}
                    className="btn-ghost min-h-8 px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                  >
                    훈련장 열기
                  </button>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              className="btn-ghost min-h-8 px-2.5 py-1 text-xs font-bold whitespace-nowrap"
            >
              닫기
            </button>
          </div>
        </div>
      ) : activePanel && activePanel.kind === 'trigger' && activeTrigger ? (
        <div
          className="rounded-lg border border-sky-400/45 bg-[#0b1220] p-3 sm:p-4 space-y-3"
          style={{ wordBreak: 'keep-all' }}
        >
          <div className="flex items-start gap-3">
            <div className="shrink-0 rounded-md border border-line-strong bg-canvas p-1">
              <PixelManagerAvatar
                avatar={state.manager.avatar}
                clubPrimaryColor={state.userClub.primaryColor}
                clubSecondaryColor={state.userClub.secondaryColor}
                size={40}
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm sm:text-[15px] font-extrabold text-white truncate">
                    {activeTrigger.label}
                  </span>
                  <span className="rounded border border-line bg-panel px-1.5 py-px text-[10px] font-bold text-slate-300 whitespace-nowrap">
                    {zoneLabelMap[activeTrigger.zone]}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  aria-label="창 닫기"
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-line bg-panel text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {activeTrigger.kind === 'whiteboard' && (
                <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed">
                  현재 포메이션 <strong className="text-emerald-300">{state.formation}</strong> ·{' '}
                  팀 전술 <strong className="text-sky-300">{TACTICS[activeTactic].name}</strong> ·{' '}
                  조직력 <strong className="text-white">{chemistry.total}</strong> · 개별 역할{' '}
                  <strong className="text-amber-300">
                    {state.playerTactics?.individualRoles.length ?? 0}/3명
                  </strong>
                  이 배치되어 있습니다.
                </p>
              )}

              {activeTrigger.kind === 'trophy_cabinet' && (
                <div className="space-y-1 text-xs sm:text-[13px] text-slate-200 leading-relaxed">
                  <p>
                    진열장에 전시된 구단 공식 트로피:{' '}
                    <strong className="text-amber-300">{trophyCount}개</strong>
                  </p>
                  {trophyCount > 0 ? (
                    <p className="text-[11px] text-slate-400">
                      최근 트로피:{' '}
                      {liveTrophies
                        .slice(-3)
                        .map((t) => t.title)
                        .join(' · ')}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      리그·자국 컵·챔피언스리그 우승을 달성하면 황금 트로피가 진열장에 1개씩 채워집니다.
                    </p>
                  )}
                </div>
              )}

              {activeTrigger.kind === 'manager_desk' && (
                <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed">
                  {nextMatchSummary ? (
                    <>
                      다음 일정:{' '}
                      <strong className="text-emerald-300">
                        {nextMatchSummary.competitionLabel} {nextMatchSummary.roundLabel}
                      </strong>{' '}
                      vs <strong className="text-white">{nextMatchSummary.opponentName}</strong> (
                      {nextMatchSummary.isHome ? '홈' : '원정'}). 부상자 {injuredNpcs.length}명 ·
                      집중 육성/역할 선수 {focusedNpcs.length}명이 훈련 중입니다.
                    </>
                  ) : (
                    <>
                      시즌 막바지 정산 단계입니다. 경기장/일정 탭에서 다음 스텝을 진행할 수 있습니다.
                    </>
                  )}
                </p>
              )}

              {activeTrigger.kind === 'medical_station' && (
                <div className="space-y-1 text-xs sm:text-[13px] text-slate-200 leading-relaxed">
                  {injuredNpcs.length > 0 ? (
                    <p>
                      현재 재활 치료 중:{' '}
                      {injuredNpcs
                        .map(
                          (n) =>
                            `${n.player.name}(${n.injuryLabel ?? '부상'} · ${n.injuryMatchesRemaining ?? 1}경기 남음)`,
                        )
                        .join(', ')}
                    </p>
                  ) : (
                    <p className="text-emerald-300 font-semibold">
                      현재 메디컬 룸 부상자가 없습니다. 스쿼드 전원 출격 가능한 상태입니다!
                    </p>
                  )}
                </div>
              )}

              {activeTrigger.kind === 'training_cones' && (
                <div className="space-y-1 text-xs sm:text-[13px] text-slate-200 leading-relaxed">
                  <p>
                    야외 잔디 구장에서 집중 육성·핵심 역할 선수{' '}
                    <strong className="text-emerald-300">{focusedNpcs.length}명</strong>이 패스·드리블
                    세션을 소화 중입니다.
                  </p>
                  <p className="text-[11px] text-slate-400">
                    직접 조작하는 패스·슈팅 미니 드릴은 Phase 2 업데이트에서 열릴 예정입니다.
                  </p>
                </div>
              )}

              {activeTrigger.kind === 'scout_desk' && (
                <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed">
                  현재 유스 아카데미에 성골 원석{' '}
                  <strong className="text-sky-300">{academyCount}명</strong>이 육성 중입니다.
                  아카데미 탭에서 스카우트 리포트 확인 및 무료 1군 콜업이 가능합니다.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {activeTrigger.kind === 'whiteboard' && (
                <button
                  type="button"
                  onClick={onOpenTacticsTab}
                  className="btn-primary min-h-8 px-3 py-1 text-xs font-extrabold whitespace-nowrap"
                >
                  전술실 열기
                </button>
              )}
              {activeTrigger.kind === 'trophy_cabinet' && (
                <button
                  type="button"
                  onClick={onOpenTrophyCabinet}
                  className="btn-primary inline-flex min-h-8 items-center gap-1.5 px-3 py-1 text-xs font-extrabold whitespace-nowrap"
                >
                  <Trophy className="h-3.5 w-3.5" />
                  트로피 보관함 열기
                </button>
              )}
              {activeTrigger.kind === 'manager_desk' && (
                <button
                  type="button"
                  onClick={onOpenMatchTab}
                  className="btn-primary min-h-8 px-3 py-1 text-xs font-extrabold whitespace-nowrap"
                >
                  경기장/일정 이동
                </button>
              )}
              {activeTrigger.kind === 'medical_station' && (
                <button
                  type="button"
                  onClick={onOpenTacticsTab}
                  className="btn-primary min-h-8 px-3 py-1 text-xs font-extrabold whitespace-nowrap"
                >
                  스쿼드 점검
                </button>
              )}
              {activeTrigger.kind === 'training_cones' && (
                <button
                  type="button"
                  onClick={onOpenTrainingTab}
                  className="btn-primary min-h-8 px-3 py-1 text-xs font-extrabold whitespace-nowrap"
                >
                  훈련장 탭 열기
                </button>
              )}
              {activeTrigger.kind === 'scout_desk' && (
                <button
                  type="button"
                  onClick={onOpenAcademyTab}
                  className="btn-primary min-h-8 px-3 py-1 text-xs font-extrabold whitespace-nowrap"
                >
                  아카데미 열기
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              className="btn-ghost min-h-8 px-2.5 py-1 text-xs font-bold whitespace-nowrap"
            >
              닫기
            </button>
          </div>
        </div>
      ) : (
        /* Compact Idle Footer Bar (Direct Shortcuts + Proximity Prompt) */
        <div className="rounded-lg border border-line bg-panel px-2.5 py-2 sm:px-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {nearbyHint ? (
              <button
                type="button"
                onClick={handleTriggerNearest}
                className="inline-flex items-center gap-1.5 rounded border border-emerald-400/50 bg-emerald-500/14 px-2.5 py-1 text-xs font-extrabold text-emerald-100 hover:bg-emerald-500/24 cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <span className="truncate max-w-[170px] sm:max-w-[260px]">
                  {nearbyHint.label}
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            ) : (
              <span className="text-[11px] sm:text-xs text-slate-400 truncate">
                선수나 시설을 클릭·탭하면 자동으로 걸어가 상호작용합니다.
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={onOpenTacticsTab}
              className="btn-ghost h-7 px-2 text-[11px] font-bold whitespace-nowrap"
            >
              전술실
            </button>
            <button
              type="button"
              onClick={onOpenTrainingTab}
              className="btn-ghost h-7 px-2 text-[11px] font-bold whitespace-nowrap"
            >
              훈련장
            </button>
            <button
              type="button"
              onClick={onOpenAcademyTab}
              className="btn-ghost h-7 px-2 text-[11px] font-bold whitespace-nowrap"
            >
              아카데미
            </button>
            <button
              type="button"
              onClick={onOpenTrophyCabinet}
              className="btn-ghost h-7 px-2 text-[11px] font-bold whitespace-nowrap"
            >
              트로피 {trophyCount}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
