import { PLOT_COUNT, buildingPose, headingOf, plotPosition } from '@contracts';
import type { BuildOption, Game, MatchState, Vec3 } from '@contracts';
import { fromHtml, part, setHtml, setText } from './dom';
import { GOLD, SHIELD } from './icons';
import { toScreen } from './projection';
import { describePlot, percent } from './view';
import type { Catalog } from './view';

/** How near the pointer must be to a plot to mean it, in metres. */
const REACH = 3.5;
const DASH_EVERY = 1.1;

type Point = { x: number; z: number };

const toLinear = (hex: string): Vec3 | null =>
  /^#[0-9a-f]{6}$/i.test(hex) ? ([1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2) as unknown as Vec3) : null;
const times = (color: Vec3, by: number): Vec3 => [color[0] * by, color[1] * by, color[2] * by];

/** Marks the plots while a building is being placed, and says what each one gives. */
export function createPlacement(game: Game) {
  const { scene, controls } = game;
  const element = fromHtml('<div class="placement"></div>');
  const note = fromHtml('<div class="note" role="status" hidden><p data-part="gain"></p><p data-part="safety"></p></div>');
  const gains = Array.from({ length: PLOT_COUNT }, () => fromHtml('<span class="gain" hidden></span>'));
  element.append(...gains, note);
  const style = getComputedStyle(document.documentElement);
  const color = (name: string, fallback: Vec3): Vec3 => toLinear(style.getPropertyValue(name).trim()) ?? fallback;

  function drawLine(from: Point, to: Point, tint: Vec3): void {
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    const length = Math.hypot(dx, dz);
    for (let at = DASH_EVERY / 2; at < length; at += DASH_EVERY) {
      const share = at / length;
      scene.draw({ visual: 'build-panel-dash', position: [from.x + dx * share, 0, from.z + dz * share], heading: headingOf(dx, dz), tint });
    }
  }

  /** Moves a label to a point in the world, whole on screen, and hides it when the point is off it. */
  function pin(label: HTMLElement, point: Point): void {
    const at = toScreen([point.x, 0, point.z], controls.view, innerWidth, innerHeight);
    label.hidden = !at || at.x < 0 || at.x > innerWidth || at.y < 0 || at.y > innerHeight;
    if (label.hidden || !at) return;
    const half = label.offsetWidth / 2;
    const x = Math.min(innerWidth - half, Math.max(half, at.x));
    label.style.translate = `${x.toFixed(1)}px ${at.y.toFixed(1)}px`;
  }

  function hide(): void {
    note.hidden = true;
    for (const label of gains) label.hidden = true;
  }

  function drawPlots(option: BuildOption, match: Readonly<MatchState>, catalog: Catalog, overPanel: boolean): void {
    const { localPlayerId } = game.session;
    const own = color('--own-color', [0.2, 1, 0.3]);
    const danger = color('--hud-danger', [1, 0.15, 0.1]);
    const ground = overPanel ? null : controls.pointer.ground;
    const distance = (plot: number) => {
      const { x, z } = plotPosition(plot);
      return ground ? Math.hypot(ground.x - x, ground.z - z) : Infinity;
    };
    const plots = Array.from({ length: PLOT_COUNT }, (_, plot) => plot);
    const nearest = plots.reduce((best, plot) => (distance(plot) < distance(best) ? plot : best), 0);
    const pointed = overPanel ? null : (controls.placementPlot ?? (distance(nearest) < REACH ? nearest : null));

    for (const plot of plots) {
      const preview = game.simulation.previewBuild(localPlayerId, option.building, plot);
      const at = plotPosition(plot);
      const label = gains[plot]!;
      const blocked = preview.problem !== null;
      if (preview.fits) {
        const tint = plot !== pointed ? times(own, 0.4) : blocked ? danger : own;
        scene.draw({ visual: preview.shielded ? 'build-panel-plot-safe' : 'build-panel-plot', position: [at.x, 0, at.z], tint });
      }
      // The plot under the pointer says it in words instead.
      const gain = !preview.fits || plot === pointed ? '' : preview.pay > 0 ? `${GOLD}+${preview.pay}` : preview.linksTo.length ? percent(preview.strength) : '';
      if (gain) {
        setHtml(label, gain);
        pin(label, at);
      } else label.hidden = true;

      if (plot !== pointed) continue;
      if (preview.fits) {
        scene.draw({
          visual: option.building, ...buildingPose({ side: option.side, plot, level: 1 }),
          tint: blocked ? [1, 0.45, 0.4] : [0.6, 1, 0.7],
        });
        for (const { id, plot: other } of match.buildings) if (preview.linksTo.includes(id)) drawLine(at, plotPosition(other), own);
      }
      const said = describePlot(option, preview, { match, catalog, localPlayerId });
      const [gives, safety] = [part(note, 'gain'), part(note, 'safety')];
      setText(gives, said.text ?? '');
      gives.hidden = !said.text;
      setHtml(safety, said.safety ? `${said.safety.shielded ? SHIELD : ''}${said.safety.text}` : '');
      safety.hidden = !said.safety;
      safety.classList.toggle('exposed', said.safety?.shielded === false);
      note.dataset.tone = said.tone;
      // On the lane's side of the plot, where neither the building nor the rest of the interface covers it.
      const towardsLane = at.z < 0 ? 1 : -1;
      note.dataset.side = towardsLane > 0 ? 'below' : 'above';
      pin(note, { x: at.x, z: at.z + towardsLane * 2.8 });
    }
    if (pointed === null) note.hidden = true;
  }

  /** Shows where the selected buildings send their units, and what they are linked to. */
  function drawSelected(match: Readonly<MatchState>): void {
    const own = color('--own-color', [0.2, 1, 0.3]);
    for (const { id, ownerId, plot, rally, links } of match.buildings) {
      if (ownerId !== game.session.localPlayerId || !controls.selection.includes(id)) continue;
      const at = plotPosition(plot);
      for (const other of match.buildings) if (links.includes(other.id)) drawLine(at, plotPosition(other.plot), times(own, 0.6));
      if (!rally) continue;
      drawLine(at, rally, own);
      scene.draw({ visual: 'build-panel-flag', position: [rally.x, 0, rally.z], tint: own });
    }
  }

  return {
    element,
    hide,
    update(match: Readonly<MatchState>, catalog: Catalog, overPanel: boolean): void {
      const { mode } = controls;
      const option = mode.type === 'place' ? catalog.building(mode.building) : undefined;
      if (option) {
        drawPlots(option, match, catalog, overPanel);
      } else {
        hide();
        drawSelected(match);
      }
    },
  };
}
