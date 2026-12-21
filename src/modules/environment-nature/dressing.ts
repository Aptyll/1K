/** Made by tools/art/environment-nature/export.py from layout.py. Do not edit by hand. */

/** Visual, x, z, heading and scale. */
type Placed = readonly [visual: string, x: number, z: number, heading: number, scale: number];

/** Plants in the free corner beside the gorge. They stand there once. */
export const EDGE: readonly Placed[] = [
  ['nature-cluster', 9.20, -9.80, 2.20, 1.00],
  ['nature-grass', 8.20, -8.00, 0.40, 1.20],
  ['nature-grass', 10.80, -8.20, 0.10, 1.00],
  ['nature-bush', 9.40, 9.40, 1.00, 0.80],
  ['nature-grass', 11.00, 8.40, 0.30, 1.00],
];

/** Plants and rocks on one stretch of 24 m. */
export const DRESSING: readonly Placed[] = [
  ['nature-tree-large', 9.40, -14.80, 0.00, 1.00],
  ['nature-cluster', 14.60, -14.90, 0.00, 0.95],
  ['nature-boulder', 12.40, -14.20, 0.60, 0.80],
  ['nature-tree-small', 18.60, -17.20, 0.00, 1.20],
  ['nature-outcrop', 23.40, -17.00, 0.20, 0.95],
  ['nature-bush', 21.40, -14.60, 1.10, 0.95],
  ['nature-tree-medium', 28.40, -16.00, 0.00, 1.05],
  ['nature-cluster', 30.60, -14.40, 3.60, 0.80],
  ['nature-bush', 10.00, 14.30, 0.70, 0.85],
  ['nature-boulder', 16.80, 14.60, 2.00, 0.50],
  ['nature-bush', 18.40, 13.90, 2.60, 0.70],
  ['nature-bush', 28.60, 14.60, 4.10, 0.90],
  ['nature-grass', 13.71, -13.30, 6.13, 0.84],
  ['nature-grass', 13.17, -13.25, 5.04, 0.89],
  ['nature-grass', 13.59, -13.32, 5.67, 1.04],
  ['nature-grass', 19.90, -13.77, 6.18, 0.98],
  ['nature-grass', 20.66, -13.86, 1.12, 1.10],
  ['nature-grass', 20.29, -13.87, 4.18, 0.87],
  ['nature-grass', 26.20, -14.59, 3.14, 1.28],
  ['nature-grass', 25.96, -14.38, 3.28, 1.12],
  ['nature-grass', 26.90, -14.67, 1.68, 1.26],
  ['nature-grass', 12.19, 13.23, 2.99, 0.91],
  ['nature-grass', 12.51, 13.19, 1.20, 1.03],
  ['nature-grass', 11.98, 13.43, 1.39, 1.28],
  ['nature-grass', 26.14, 13.67, 4.64, 0.82],
  ['nature-grass', 26.18, 13.58, 5.15, 0.94],
  ['nature-grass', 25.43, 13.69, 6.11, 1.01],
];
