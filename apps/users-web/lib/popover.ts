const NAV = 64; // barre collée en haut de la page
const MARGIN = 8;
const MAX_HEIGHT = 320;

export type Placement = { side: 'top' | 'bottom'; maxHeight: number };

/** Côté et hauteur d'un panneau ouvert depuis un bouton, pour rester à l'écran. */
export function popoverPlacement(
  button: { top: number; bottom: number },
  viewportHeight: number,
): Placement {
  const below = viewportHeight - button.bottom - MARGIN;
  const above = button.top - NAV - MARGIN;
  const side = below >= MAX_HEIGHT || below >= above ? 'bottom' : 'top';
  return { side, maxHeight: Math.min(MAX_HEIGHT, side === 'bottom' ? below : above) };
}
