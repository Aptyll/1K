import type { SettingsSection, SettingsStore } from '@contracts';
import { isFullScreen, setFullScreen } from './full-screen';
import type { ICONS } from './icons';
import { MARKERS } from './page';
import { rowsFor, toggle } from './rows';
import type { Row } from './rows';

export interface Section {
  id: SettingsSection;
  name: string;
  icon: keyof typeof ICONS;
  rows(settings: SettingsStore): Row[];
}

/** Every page of the menu but the keys, which are in keys-page.ts. */
export const SECTIONS: readonly Section[] = [
  {
    id: 'graphics',
    name: 'Graphics',
    icon: 'graphics',
    rows(settings) {
      const add = rowsFor(settings, 'graphics');
      return [
        toggle('Full screen', 'Best for scrolling at the screen edges.', isFullScreen, setFullScreen),
        add.slider('resolution', 'Resolution', 0.5, 1, 'Lower runs faster but looks softer.'),
        add.choice('frameLimit', 'Frame rate limit', [
          { value: 30, label: '30' },
          { value: 60, label: '60' },
          { value: 120, label: '120' },
          { value: 144, label: '144' },
          { value: 0, label: 'None' },
        ], 'A limit keeps the computer cooler and quieter.'),
        add.slider('brightness', 'Brightness', 0.6, 1.4),
        add.toggle('showFrameRate', 'Show frame rate'),
      ];
    },
  },
  {
    id: 'audio',
    name: 'Audio',
    icon: 'audio',
    rows(settings) {
      const add = rowsFor(settings, 'audio');
      return [
        add.slider('master', 'Everything', 0, 1),
        add.slider('music', 'Music', 0, 1),
        add.slider('effects', 'Battle', 0, 1, 'Units, buildings and explosions.'),
        add.slider('interface', 'Buttons and alerts', 0, 1),
        add.toggle('muteInBackground', 'Mute in the background', 'Silent while you use another window.'),
      ];
    },
  },
  {
    id: 'controls',
    name: 'Mouse and camera',
    icon: 'controls',
    rows(settings) {
      const add = rowsFor(settings, 'controls');
      return [
        add.toggle('edgeScroll', 'Scroll at the screen edges'),
        add.slider('edgeScrollSpeed', 'Edge scroll speed', 0.25, 2),
        add.slider('keyScrollSpeed', 'Arrow key scroll speed', 0.25, 2),
        add.slider('dragSpeed', 'Middle button drag speed', 0.25, 2),
        add.toggle('invertDrag', 'Reverse the drag direction', 'Off: the ground follows your hand.'),
        add.slider('zoomSpeed', 'Wheel zoom speed', 0.25, 2),
      ];
    },
  },
  {
    id: 'gameplay',
    name: 'Gameplay',
    icon: 'gameplay',
    rows(settings) {
      const add = rowsFor(settings, 'gameplay');
      return [
        add.choice('healthBars', 'Health bars', [
          { value: 'selected', label: 'Selected' },
          { value: 'damaged', label: 'Damaged' },
          { value: 'always', label: 'Always' },
        ], 'Selected units always show theirs.'),
        add.toggle('orderMarkers', 'Order markers', 'A ring where you send your units.'),
        add.toggle('sideRings', 'Side rings', 'Under every unit: broken rings for robots, leaves for nature.'),
        add.toggle('matchClock', 'Match clock', 'The time at the top of the screen.'),
      ];
    },
  },
  {
    id: 'interface',
    name: 'Interface and accessibility',
    icon: 'interface',
    rows(settings) {
      const add = rowsFor(settings, 'interface');
      return [
        add.choice('scale', 'Interface size', [
          { value: 0.8, label: '80%' },
          { value: 1, label: '100%' },
          { value: 1.2, label: '120%' },
          { value: 1.5, label: '150%' },
        ]),
        add.choice('markerColors', 'You and the enemy', [
          { value: 'green-red', label: 'Green, red', colors: MARKERS['green-red'] },
          { value: 'blue-orange', label: 'Blue, orange', colors: MARKERS['blue-orange'] },
          { value: 'white-magenta', label: 'White, pink', colors: MARKERS['white-magenta'] },
        ], 'Colors of rings and health bars.'),
        add.choice('cursorSize', 'Pointer size', [
          { value: 'normal', label: 'Normal' },
          { value: 'large', label: 'Large' },
          { value: 'huge', label: 'Huge' },
        ]),
        add.toggle('highContrast', 'High contrast', 'Solid panels and brighter text.'),
        add.toggle('reduceMotion', 'Reduce motion', 'Fewer moving parts in menus and panels.'),
      ];
    },
  },
];
