import type { TunnelPicture, TunnelStory } from './pictureTypes';
import { TUNNEL_MEET_PICTURES } from './pictures/meet';
import { TUNNEL_WAIT_PICTURES } from './pictures/wait';

export const TUNNEL_PICTURES: Readonly<Record<string, TunnelPicture>> = { ...TUNNEL_MEET_PICTURES, ...TUNNEL_WAIT_PICTURES };

const STORY_OF_EVENT: Readonly<Record<string, TunnelStory>> = {
  rs_tunnel: 'meet',
  lr_pos_08_mf_cup_battle: 'midfield',
  lr_plr_06_ace_big_match_talk: 'song',
  lr_plr_12_ucl_revenge_fire: 'grass',
};

/** what an event in the tunnel is about; one this list does not know shows whoever it brings */
export function tunnelStoryOf(eventId: string | undefined, who: { readonly rival: boolean; readonly player: boolean }): TunnelStory {
  return STORY_OF_EVENT[eventId ?? ''] ?? (who.rival ? 'meet' : who.player ? 'grass' : 'midfield');
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  return (h ^ (h >>> 13)) >>> 0;
}

/** One picture for an event, the same before and after the answer. */
export function pickTunnelPicture(story: TunnelStory, seed = ''): string {
  const names = Object.keys(TUNNEL_PICTURES).filter((name) => TUNNEL_PICTURES[name].story === story);
  return names[hash(seed) % names.length];
}
